const SOURCE_NAME = "《思高聖經譯釋本》";
const SOURCE_HOME = "https://www.ccreadbible.org/chinesebible/sigao";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function valueLabel(value) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    return value.title || value.name || value.label || value.ref || value.to || "";
  }
  return "";
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`無法載入 ${url}（HTTP ${response.status}）`);
  return response.json();
}

async function loadTopicIndex() {
  try {
    return await fetchJson("./site/topics-index.json");
  } catch (rootError) {
    try {
      return await fetchJson("./topics-index.json");
    } catch {
      throw rootError;
    }
  }
}

async function renderTopicIndex() {
  const index = document.querySelector("#topic-index");
  if (!index) return;

  try {
    const topics = await loadTopicIndex();
    if (!Array.isArray(topics) || topics.length === 0) {
      index.innerHTML = '<p class="muted">目前沒有可顯示的主題。</p>';
      return;
    }

    const BOOK_ORDER = [
      "瑪竇福音", "馬爾谷福音", "路加福音", "若望福音", "宗徒大事錄",
      "羅馬書", "格林多前書", "格林多後書", "迦拉達書", "厄弗所書",
      "斐理伯書", "哥羅森書", "得撒洛尼前書", "得撒洛尼後書",
      "弟茂德前書", "弟茂德後書", "弟鐸書", "費肋孟書", "希伯來書",
      "雅各伯書", "伯多祿前書", "伯多祿後書", "若望一書", "若望二書",
      "若望三書", "猶達書", "默示錄"
    ];
    const BOOK_CHAPTERS = {
      "瑪竇福音": 28, "馬爾谷福音": 16, "路加福音": 24, "若望福音": 21,
      "宗徒大事錄": 28, "羅馬書": 16, "格林多前書": 16, "格林多後書": 13,
      "迦拉達書": 6, "厄弗所書": 6, "斐理伯書": 4, "哥羅森書": 4,
      "得撒洛尼前書": 5, "得撒洛尼後書": 3, "弟茂德前書": 6, "弟茂德後書": 4,
      "弟鐸書": 3, "費肋孟書": 1, "希伯來書": 13, "雅各伯書": 5,
      "伯多祿前書": 5, "伯多祿後書": 3, "若望一書": 5, "若望二書": 1,
      "若望三書": 1, "猶達書": 1, "默示錄": 22
    };
    // 覆蓋格子：彙總全部主題 passage_chapters（索引產生器由 topic.json passages 算出）
    const coverage = new Map(BOOK_ORDER.map((book) => [book, new Set()]));
    for (const topic of topics) {
      const chapters = topic.passage_chapters;
      if (!chapters || typeof chapters !== "object") continue;
      for (const [book, list] of Object.entries(chapters)) {
        if (!coverage.has(book) || !Array.isArray(list)) continue;
        for (const chapter of list) {
          if (Number.isInteger(chapter) && chapter >= 1 && chapter <= BOOK_CHAPTERS[book]) {
            coverage.get(book).add(chapter);
          }
        }
      }
    }
    const coverageCells = (book) => {
      const total = BOOK_CHAPTERS[book];
      if (!total) return "";
      const anchored = coverage.get(book) || new Set();
      const cells = Array.from({ length: total }, (_, i) => i + 1)
        .map((chapter) => `<span class="coverage-cell ${anchored.has(chapter) ? "is-anchored" : "is-pending"}" title="${escapeHtml(book)}第 ${chapter} 章${anchored.has(chapter) ? "已錨定" : "待補"}">${chapter}</span>`)
        .join("");
      return `<span class="coverage-cells" role="img" aria-label="${escapeHtml(book)}已錨定 ${anchored.size}/${total} 章，綠色已錨定、橘色待補">${cells}</span>`;
    };

    const groups = new Map(BOOK_ORDER.map((book) => [book, []]));
    for (const topic of topics) {
      const book = groups.has(topic.book) ? topic.book : "其他";
      if (!groups.has(book)) groups.set(book, []);
      groups.get(book).push(topic);
    }

    index.innerHTML = [...groups.entries()]
      .filter(([, items]) => items.length > 0)
      .map(([book, items]) => `
        <section class="book-group" aria-label="${escapeHtml(book)}">
          <h3 class="book-heading"><span class="book-heading-main">${escapeHtml(book)}（${items.length} 個主題）</span><span class="book-heading-coverage">${coverageCells(book)}<span class="coverage-count">已錨定 ${(coverage.get(book) || new Set()).size}/${BOOK_CHAPTERS[book] || 0} 章</span></span></h3>
          <div class="topic-grid">
            ${items.map((topic) => {
              const title = escapeHtml(topic.title || topic.id);
              const subtitle = topic.subtitle ? `<p class="muted">${escapeHtml(topic.subtitle)}</p>` : "";
              return `
                <article class="topic-card">
                  <h4><a href="./site/topic.html?id=${encodeURIComponent(topic.id)}">${title}</a></h4>
                  ${subtitle}
                </article>
              `;
            }).join("")}
          </div>
        </section>
      `).join("");
  } catch (error) {
    index.innerHTML = `<p class="muted">主題索引載入失敗：${escapeHtml(error.message)}</p>`;
  }
}

function renderPassages(passages) {
  const items = asArray(passages);
  if (items.length === 0) return "";

  const cards = items.map((passage) => {
    if (!passage || typeof passage !== "object") return "";
    const book = escapeHtml(passage.book || "");
    const ref = escapeHtml(passage.ref || "");
    const sourceUrl = typeof passage.source_url === "string" ? passage.source_url : "";
    const label = [book, ref].filter(Boolean).join(" ");
    const heading = sourceUrl
      ? `<h3><a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener">${label}</a></h3>`
      : `<h3>${label || "經文段落"}</h3>`;

    const points = asArray(passage.unique_points)
      .map((point) => `<li>${escapeHtml(point)}</li>`)
      .join("");

    return `
      <article class="data-card">
        ${heading}
        ${points ? `<ul>${points}</ul>` : ""}
      </article>
    `;
  }).filter(Boolean).join("");

  return cards ? `
    <section class="topic-section topic-section--wide">
      <p class="eyebrow">經文段落</p>
      <h2>四福音／經文對照</h2>
      <div class="passage-grid">${cards}</div>
    </section>
  ` : "";
}

function renderCrossrefs(crossrefs) {
  const items = asArray(crossrefs);
  if (items.length === 0) return "";

  const cards = items.map((crossref) => {
    if (!crossref || typeof crossref !== "object") return "";
    const relation = crossref.relation ? `<p><strong>${escapeHtml(crossref.relation)}</strong></p>` : "";
    const pair = [crossref.from, crossref.to].filter(Boolean).map(escapeHtml).join(" ↔ ");
    const basis = crossref.basis ? `<p>出處類型：${escapeHtml(crossref.basis)}</p>` : "";
    const note = crossref.note ? `<p>${escapeHtml(crossref.note)}</p>` : "";
    const source = crossref.source_url
      ? `<p><a href="${escapeHtml(crossref.source_url)}" target="_blank" rel="noopener">來源連結</a></p>`
      : "";

    return `
      <article class="data-card">
        ${relation}
        ${pair ? `<p>${pair}</p>` : ""}
        ${basis}
        ${note}
        ${source}
      </article>
    `;
  }).filter(Boolean).join("");

  return cards ? `
    <section class="topic-section topic-section--wide">
      <p class="eyebrow">串珠線</p>
      <h2>相關連繫</h2>
      <div class="crossref-grid">${cards}</div>
    </section>
  ` : "";
}

function renderTagSection(title, eyebrow, values) {
  const items = asArray(values).map(valueLabel).filter(Boolean);
  if (items.length === 0) return "";

  return `
    <section class="topic-section topic-section--tags">
      <p class="eyebrow">${escapeHtml(eyebrow)}</p>
      <h2>${escapeHtml(title)}</h2>
      <ul class="tag-list">${items.map((item) => `<li><a class="tag-link" href="../index.html?q=${encodeURIComponent(item)}" title="看所有涉及「${escapeHtml(item)}」的主題">${escapeHtml(item)}</a></li>`).join("")}</ul>
    </section>
  `;
}

async function renderTopic() {
  const host = document.querySelector("#topic");
  if (!host) return;

  const id = new URL(location.href).searchParams.get("id");
  if (!id) {
    host.innerHTML = '<p class="muted">未指定主題。</p>';
    return;
  }

  try {
    const topic = await fetchJson(`../topics/${encodeURIComponent(id)}/topic.json`);
    const title = topic.title || topic.id || id;
    document.title = `${title}｜聖經小磐石`;

    host.innerHTML = `
      <header class="topic-header">
        <p class="eyebrow">${escapeHtml(topic.status || "主題")}</p>
        <h1>${escapeHtml(title)}</h1>
        ${topic.subtitle ? `<p class="subtitle">${escapeHtml(topic.subtitle)}</p>` : ""}
      </header>
      ${topic.scene ? `<figure style="margin:0 0 20px"><img src="../${escapeHtml(topic.scene)}" alt="主場景示意圖" style="width:100%;border-radius:16px;display:block"><figcaption class="muted">主場景示意圖（人物外貌與場景為想像）</figcaption></figure>` : ""}
      ${topic.scene2 ? `<figure style="margin:0 0 20px"><img src="../${escapeHtml(topic.scene2)}" alt="補充場景示意圖" style="width:100%;border-radius:16px;display:block"><figcaption class="muted">補充場景示意圖（依據董思高串珠構圖，人物外貌與場景為想像）</figcaption></figure>` : ""}
      <p style="display:flex;gap:10px;flex-wrap:wrap">${asArray(topic.tools).map(t=>`<a href="../${escapeHtml(t.href)}" style="background:#c9973f;color:#171208;padding:10px 18px;border-radius:999px;font-weight:700;text-decoration:none">${escapeHtml(t.label)}</a>`).join("")}</p><div class="topic-content">
        ${renderTagSection("人物", "人物入口", topic.people)}
        ${renderTagSection("地點", "地點入口", topic.places)}
        ${renderTagSection("主題", "主題延續", topic.themes)}
        ${renderPassages(topic.passages)}
        ${renderCrossrefs(topic.crossrefs)}
      </div>
    `;

    const source = document.querySelector("#topic-source");
    if (source) {
      source.innerHTML = `經文來源：<a href="${SOURCE_HOME}" target="_blank" rel="noopener">${SOURCE_NAME}</a>，方濟會思高讀經推廣中心線上版`;
    }
  } catch (error) {
    host.innerHTML = `<p class="muted">主題載入失敗：${escapeHtml(error.message)}</p>`;
  }
}

async function searchTopics(query) {
  const index = await loadTopicIndex();
  const topics = await Promise.all(asArray(index).map(async (entry) => {
    try {
      return await fetchJson(`./topics/${encodeURIComponent(entry.id)}/topic.json`);
    } catch {
      return null;
    }
  }));

  const normalized = query.trim().toLocaleLowerCase("zh-Hant");
  if (!normalized) return [];

  return topics.filter(Boolean).filter((topic) => {
    const searchable = [
      topic.title,
      topic.subtitle,
      topic.id,
      ...asArray(topic.people).map(valueLabel),
      ...asArray(topic.places).map(valueLabel),
      ...asArray(topic.themes).map(valueLabel),
      ...asArray(topic.passages).flatMap((passage) =>
        typeof passage === "object" ? [passage.book, passage.ref, ...(passage.unique_points || [])] : []
      )
    ].filter(Boolean).join(" ").toLocaleLowerCase("zh-Hant");
    return searchable.includes(normalized);
  });
}

function setupSearch() {
  const form = document.querySelector("#site-search");
  const input = document.querySelector("#search-input");
  const results = document.querySelector("#search-results");
  if (!form || !input || !results) return;

  const runSearch = async () => {
    const query = input.value;
    results.innerHTML = '<p class="muted">搜尋中…</p>';

    try {
      const matches = await searchTopics(query);
      if (!query.trim()) {
        results.innerHTML = '<p class="muted">請輸入關鍵字。</p>';
        return;
      }
      if (matches.length === 0) {
        results.innerHTML = '<p class="muted">找不到相符主題。</p>';
        return;
      }

      results.innerHTML = matches.map((topic) => `
        <article class="search-card">
          <h3><a href="./site/topic.html?id=${encodeURIComponent(topic.id)}">${escapeHtml(topic.title || topic.id)}</a></h3>
          ${topic.subtitle ? `<p class="muted">${escapeHtml(topic.subtitle)}</p>` : ""}
        </article>
      `).join("");
    } catch (error) {
      results.innerHTML = `<p class="muted">搜尋失敗：${escapeHtml(error.message)}</p>`;
    }
  };

  form.onsubmit = (event) => {
    event.preventDefault();
    const query = input.value.trim();
    const url = new URL(location.href);
    if (query) url.searchParams.set("q", query); else url.searchParams.delete("q");
    history.replaceState(null, "", url);
    runSearch();
  };

  const initialQuery = new URL(location.href).searchParams.get("q");
  if (initialQuery) {
    input.value = initialQuery;
    runSearch().then(() => {
      results.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}

renderTopicIndex();
renderTopic();
setupSearch();
