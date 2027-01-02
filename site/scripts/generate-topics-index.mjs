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
      book: mainBook(topic)
    });
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

topics.sort((a, b) => (a.title || a.id).localeCompare(b.title || b.id, "zh-Hant"));

await mkdir(outputDir, { recursive: true });
await writeFile(outputFile, `${JSON.stringify(topics, null, 2)}\n`, "utf8");
console.log(`Generated ${topics.length} topic entries in site/topics-index.json`);
