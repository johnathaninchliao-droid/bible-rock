import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "..", "..");
const topicsDir = join(repoRoot, "topics");
const outputDir = join(repoRoot, "site");
const outputFile = join(outputDir, "topics-index.json");

const NT_BOOKS = [
  "瑪竇福音", "馬爾谷福音", "路加福音", "若望福音", "宗徒大事錄",
  "羅馬書", "格林多前書", "格林多後書", "迦拉達書", "厄弗所書",
  "斐理伯書", "哥羅森書", "得撒洛尼前書", "得撒洛尼後書",
  "弟茂德前書", "弟茂德後書", "弟鐸書", "費肋孟書", "希伯來書",
  "雅各伯書", "伯多祿前書", "伯多祿後書", "若望一書", "若望二書",
  "若望三書", "猶達書", "默示錄"
];

const NT_CHAPTERS = {
  "瑪竇福音": 28, "馬爾谷福音": 16, "路加福音": 24, "若望福音": 21,
  "宗徒大事錄": 28, "羅馬書": 16, "格林多前書": 16, "格林多後書": 13,
  "迦拉達書": 6, "厄弗所書": 6, "斐理伯書": 4, "哥羅森書": 4,
  "得撒洛尼前書": 5, "得撒洛尼後書": 3, "弟茂德前書": 6, "弟茂德後書": 4,
  "弟鐸書": 3, "費肋孟書": 1, "希伯來書": 13, "雅各伯書": 5,
  "伯多祿前書": 5, "伯多祿後書": 3, "若望一書": 5, "若望二書": 1,
  "若望三書": 1, "猶達書": 1, "默示錄": 22
};

// 覆蓋章節：由 passages 解析已錨定章號（首頁覆蓋格子用）。
// ref 形式：書卷名可省（用 passage.book）；「14:13-21」同章節範圍；
// 「8-9」章範圍；「2:23-3:6」跨章；單章書卷（如費肋孟書 1-7 為節）一律第 1 章。
function passageChapters(topic) {
  const result = {};
  const passages = Array.isArray(topic.passages) ? topic.passages : [];
  for (const passage of passages) {
    if (!passage || typeof passage !== "object") continue;
    let book = NT_BOOKS.includes(passage.book) ? passage.book : "";
    let ref = typeof passage.ref === "string" ? passage.ref.trim() : "";
    if (!book) {
      const found = [...NT_BOOKS].sort((a, b) => b.length - a.length)
        .find((name) => ref.startsWith(name));
      if (!found) continue;
      book = found;
      ref = ref.slice(found.length).trim();
    }
    const total = NT_CHAPTERS[book];
    if (!result[book]) result[book] = new Set();
    if (total === 1) {
      result[book].add(1);
      continue;
    }
    const match = ref.match(/^(\d+)(:\d+)?(?:\s*[-–—~]\s*(\d+)(:\d+)?)?/);
    if (!match) continue;
    const start = Number(match[1]);
    let end = start;
    if (match[3] && (match[4] || !match[2])) end = Number(match[3]);
    for (let chapter = start; chapter <= Math.min(end, total); chapter += 1) {
      if (chapter >= 1) result[book].add(chapter);
    }
  }
  return Object.fromEntries(
    Object.entries(result).map(([book, chapters]) => [book, [...chapters].sort((a, b) => a - b)])
  );
}

// 主卷歸類：標題前綴（「書卷：主題」）優先，否則用第一段 passages 的書卷。
function mainBook(topic) {
  const title = typeof topic.title === "string" ? topic.title : "";
  const prefix = title.includes("：") ? title.split("：")[0] : "";
  if (NT_BOOKS.includes(prefix)) return prefix;
  const passages = Array.isArray(topic.passages) ? topic.passages : [];
  for (const passage of passages) {
    if (!passage || typeof passage !== "object") continue;
    if (NT_BOOKS.includes(passage.book)) return passage.book;
    const ref = typeof passage.ref === "string" ? passage.ref : "";
    const book = [...NT_BOOKS].sort((a, b) => b.length - a.length)
      .find((name) => ref.startsWith(name));
    if (book) return book;
  }
  return "";
}

const entries = await readdir(topicsDir, { withFileTypes: true });
const topics = [];

for (const entry of entries) {
  if (!entry.isDirectory()) continue;

  const topicFile = join(topicsDir, entry.name, "topic.json");
  try {
    const raw = await readFile(topicFile, "utf8");
    const topic = JSON.parse(raw);
    topics.push({
      id: typeof topic.id === "string" && topic.id ? topic.id : entry.name,
      title: typeof topic.title === "string" ? topic.title : "",
      subtitle: typeof topic.subtitle === "string" ? topic.subtitle : "",
      status: typeof topic.status === "string" ? topic.status : "",
      book: mainBook(topic),
      passage_chapters: passageChapters(topic)
    });
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

topics.sort((a, b) => (a.title || a.id).localeCompare(b.title || b.id, "zh-Hant"));

await mkdir(outputDir, { recursive: true });
await writeFile(outputFile, `${JSON.stringify(topics, null, 2)}\n`, "utf8");
console.log(`Generated ${topics.length} topic entries in site/topics-index.json`);
