#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ ! -f game-src/src/App.tsx ]; then
  git submodule update --init --recursive -- game-src
fi

# 並行実行中に別の処理がパッチを戻さないよう、最後の利用者が片付ける。
patch=../scripts/game-types.patch
lock=$(git -C game-src rev-parse --absolute-git-dir)/web-types
mkdir -p "$lock"
acquire() {
  tries=0
  while ! mkdir "$lock/busy" 2>/dev/null; do
    tries=$((tries + 1))
    if [ "$tries" -ge 100 ]; then
      echo "ゲームのパッチ処理がロックされています $lock/busy" >&2
      exit 1
    fi
    sleep 0.1
  done
  for pid in "$lock"/[0-9]*; do
    [ -f "$pid" ] || continue
    kill -0 "${pid##*/}" 2>/dev/null || rm -f "$pid"
  done
}
cleanup() {
  acquire
  rm -f "$lock/$$"
  if ! ls "$lock" | grep -q '^[0-9]'; then
    if [ -f "$lock/applied" ]; then
      git -C game-src apply --reverse "$patch" && rm -f "$lock/applied"
    fi
  fi
  rmdir "$lock/busy"
}
acquire
if ! git -C game-src apply --reverse --check "$patch" 2>/dev/null; then
  git -C game-src apply "$patch" || { rmdir "$lock/busy"; exit 1; }
  touch "$lock/applied"
fi
touch "$lock/$$"
rmdir "$lock/busy"
trap cleanup EXIT
"$@"
