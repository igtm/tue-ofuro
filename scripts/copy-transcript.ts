import fs from "node:fs";

type Word = { startOffset?: string; endOffset?: string; speakerLabel?: string };
type Result = { alternatives?: { words?: Word[] }[] };

function seconds(time: string) {
  return time.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

function speakerNote(vtt: string, results: Result[]) {
  const words = results.flatMap((result) =>
    (result.alternatives?.[0]?.words ?? []).map((word) => ({
      start: parseFloat(word.startOffset ?? "0"),
      end: parseFloat(word.endOffset ?? ""),
      speaker: Number(word.speakerLabel),
    }))
  );
  const speakers = new Map<number, number>();
  const labels = vtt
    .trim()
    .split(/\n\s*\n/u)
    .flatMap((block) => {
      if (!block.includes("-->")) return [];
      const range = block.match(/^([\d:.]+)\s+-->\s+([\d:.]+)/m);
      if (!range) return ["0"];
      const start = seconds(range[1]);
      const end = seconds(range[2]);
      const matched = words.filter(
        (word) => word.start < end && word.end > start
      );
      const ids = new Set(matched.map((word) => word.speaker));
      const colors: number[] = [];
      for (const id of Array.from(ids)) {
        if (!Number.isSafeInteger(id) || id < 0) continue;
        if (!speakers.has(id)) speakers.set(id, speakers.size + 1);
        colors.push(speakers.get(id)!);
      }
      return [colors.join("+") || "0"];
    });
  return labels.some((label) => label !== "0")
    ? "\n\nNOTE speakers " + labels.join(",") + "\n"
    : "";
}

const [, , source, destination] = process.argv;
if (!source?.endsWith(".vtt") || !destination?.endsWith(".vtt")) {
  throw new Error("入力と出力の VTT パスを指定してください");
}
const raw = source.slice(0, -4) + ".raw.json";
const vtt = fs.readFileSync(source, "utf8");
let note = "";
if (fs.existsSync(raw)) {
  try {
    note = speakerNote(vtt, JSON.parse(fs.readFileSync(raw, "utf8")).results);
  } catch {
    console.warn("話者情報を読み取れないため字幕のみ保存します", source);
  }
}
fs.writeFileSync(destination, vtt + note);
