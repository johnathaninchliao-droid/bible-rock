import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "..", "..");
const topicsDir = join(repoRoot, "topics");
const outputDir = join(repoRoot, "site");
const outputFile = join(outputDir, "topics-index.json");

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
      status: typeof topic.status === "string" ? topic.status : ""
    });
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

topics.sort((a, b) => (a.title || a.id).localeCompare(b.title || b.id, "zh-Hant"));

await mkdir(outputDir, { recursive: true });
await writeFile(outputFile, `${JSON.stringify(topics, null, 2)}\n`, "utf8");
console.log(`Generated ${topics.length} topic entries in site/topics-index.json`);
