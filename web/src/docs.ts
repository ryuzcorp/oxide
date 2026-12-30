import "./base.css";
import * as stylex from "@stylexjs/stylex";
import { badge } from "coatx/badge";
import { button } from "coatx/button";
import { theme, themeVars, type ThemeMode } from "coatx/themes.stylex";
import docsMd from "../../DOCS.md?raw";
import { docsUi } from "./docs.stylex";
import { js_html, oxide_html } from "./highlight.js";
import { ui } from "./styles.stylex";
import { getCoatxOverrides, oxideDarkSyntax, oxideLightSyntax } from "./theme.stylex";

if (import.meta.env.DEV) {
  // @ts-expect-error virtual module provided by @stylexjs/unplugin
  import("virtual:stylex:runtime");
}

const THEME_KEY = "oxide.theme.v1";
const PREFILL_KEY = "oxide.playground.prefill";

const SUN_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l1.41 1.41"/></svg>`;
const MOON_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg>`;
const LOGO_SVG = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="flex:0 0 auto;display:block"><rect x="2" y="2" width="20" height="20" rx="5" fill="#f97316" fill-opacity="0.16" stroke="#f97316" stroke-width="1.6"/><path d="M7.5 8.5l4 3.5-4 3.5M13 15.5h3.5" fill="none" stroke="#fb923c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const sx = (...s: stylex.StyleXStyles[]) => stylex.props(...s).className ?? "";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/`[^`]*`/g, (m) => m.slice(1, -1))
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const TOK_MAP: Record<string, () => string> = {
  kw: () => sx(ui.tokKw),
  ty: () => sx(ui.tokTy),
  var: () => sx(ui.tokVar),
  fn: () => sx(ui.tokFn),
  str: () => sx(ui.tokStr),
  interp: () => sx(ui.tokInterp),
  num: () => sx(ui.tokNum),
  bool: () => sx(ui.tokBool),
  cmt: () => sx(ui.tokCmt),
  op: () => sx(ui.tokOp),
};
const tokCls = (k: string) => TOK_MAP[k]?.() ?? "";

function renderInline(raw: string): string {
  const parts: string[] = [];
  let s = raw;
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\*[^*]+\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(s)) !== null) {
    if (m.index > last) parts.push(esc(s.slice(last, m.index)));
    const tok = m[0];
    if (tok.startsWith("`")) {
      parts.push(`<code class="${sx(docsUi.inlineCode)}">${esc(tok.slice(1, -1))}</code>`);
    } else if (tok.startsWith("**")) {
      parts.push(`<strong>${esc(tok.slice(2, -2))}</strong>`);
    } else if (tok.startsWith("*")) {
      parts.push(`<em>${esc(tok.slice(1, -1))}</em>`);
    } else if (tok.startsWith("[")) {
      const lm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok);
      if (lm) {
        const href = lm[2];
        const ext = href.startsWith("http") ? ` target="_blank" rel="noreferrer"` : "";
        parts.push(`<a class="${sx(docsUi.link)}" href="${esc(href)}"${ext}>${esc(lm[1])}</a>`);
      } else {
        parts.push(esc(tok));
      }
    }
    last = m.index + tok.length;
  }
  if (last < s.length) parts.push(esc(s.slice(last)));
  return parts.join("");
}

interface TocEntry {
  id: string;
  label: string;
}

const codeSnippets: string[] = [];

function parseMarkdown(md: string): { html: string; toc: TocEntry[] } {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  const toc: TocEntry[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fence = /^```(\w*)/.exec(line);
    if (fence) {
      const lang = fence[1] || "text";
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      const rawCode = buf.join("\n");
      const snippetId = codeSnippets.push(rawCode) - 1;
      const isOxide = lang === "oxide" || lang === "oxi" || lang === "gleam";
      const isJs = lang === "js" || lang === "javascript" || lang === "ts";
      const highlighted = isOxide
        ? oxide_html(rawCode, tokCls)
        : isJs
          ? js_html(rawCode, tokCls)
          : esc(rawCode);
      const tryBtn = isOxide
        ? `<button type="button" data-try-snippet="${snippetId}" class="${button({ variant: "default", size: "xs" })}">Try in Playground</button>`
        : "";
      out.push(
        `<div class="${sx(docsUi.codeWrap)}"><div class="${sx(docsUi.codeHead)}"><span>${esc(lang === "gleam" ? "oxi" : lang)}</span><div class="${sx(docsUi.codeActions)}">${tryBtn}<button type="button" data-copy-snippet="${snippetId}" class="${button({ variant: "ghost", size: "xs" })}">Copy</button></div></div><pre class="${sx(docsUi.pre)}"><code>${highlighted}</code></pre></div>`,
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // HR
    if (/^---+$/.test(line.trim())) {
      out.push(`<hr class="${sx(docsUi.hr)}" />`);
      i++;
      continue;
    }

    // Headings
    const hm = /^(#{1,4})\s+(.+)$/.exec(line);
    if (hm) {
      const level = hm[1].length;
      const rawText = hm[2].trim();
      const id = slugify(rawText);
      const clsMap = { 1: docsUi.h1, 2: docsUi.h2, 3: docsUi.h3, 4: docsUi.h4 } as const;
      if (level === 2 && rawText !== "Table of Contents") {
        toc.push({ id, label: rawText.replace(/`/g, "") });
      }
      out.push(`<h${level} id="${esc(id)}" class="${sx(clsMap[level as 1 | 2 | 3 | 4])}">${renderInline(rawText)}</h${level}>`);
      i++;
      continue;
    }

    // Table
    if (line.includes("|") && i + 1 < lines.length && /^\|?[\s:|-]+\|/.test(lines[i + 1])) {
      const splitRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      out.push(
        `<div class="${sx(docsUi.tableWrap)}"><table class="${sx(docsUi.table)}"><thead><tr>${headers.map((h) => `<th class="${sx(docsUi.th)}">${renderInline(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td class="${sx(docsUi.td)}">${renderInline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`,
      );
      continue;
    }

    // Blockquote
    if (line.startsWith(">")) {
      const qbuf: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) {
        qbuf.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      out.push(`<blockquote class="${sx(docsUi.blockquote)}">${qbuf.map(renderInline).join("<br />")}</blockquote>`);
      continue;
    }

    // List
    if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const ordered = /^\d+\.\s+/.test(line);
      const items: string[] = [];
      while (i < lines.length && (/^[-*]\s+/.test(lines[i]) || /^\d+\.\s+/.test(lines[i]))) {
        items.push(lines[i].replace(/^(?:[-*]|\d+\.)\s+/, ""));
        i++;
      }
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag} class="${sx(docsUi.ul)}">${items.map((it) => `<li class="${sx(docsUi.li)}">${renderInline(it)}</li>`).join("")}</${tag}>`);
      continue;
    }

    // Paragraph
    const pbuf: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].startsWith("#") &&
      !lines[i].startsWith("```") &&
      !lines[i].startsWith(">") &&
      !/^---+$/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i]) &&
      !/^\d+\.\s+/.test(lines[i])
    ) {
      pbuf.push(lines[i]);
      i++;
    }
    out.push(`<p class="${sx(docsUi.p)}">${renderInline(pbuf.join(" "))}</p>`);
  }

  return { html: out.join("\n"), toc };
}

function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch { /* ignore */ }
  return "dark";
}

function main(): void {
  const root = document.getElementById("docs-app");
  if (!root) return;

  let mode: ThemeMode = loadTheme();
  const { html, toc } = parseMarkdown(docsMd);

  const applyTheme = (m: ThemeMode) => {
    mode = m;
    try { localStorage.setItem(THEME_KEY, m); } catch { /* ignore */ }
    const syn = m === "dark" ? oxideDarkSyntax : oxideLightSyntax;
    root.className = `${theme(m)} ${stylex.props(docsUi.shell, syn).className}`;
    const vars = themeVars(getCoatxOverrides(m));
    if (vars) {
      for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    }
    const btn = document.getElementById("docs-theme-btn");
    if (btn) btn.innerHTML = m === "dark" ? SUN_ICON : MOON_ICON;
  };

  root.innerHTML = `
    <header class="${sx(docsUi.topbar)}">
      <a href="../" class="${sx(docsUi.brand)}">
        ${LOGO_SVG}
        <span class="${sx(docsUi.wordmark)}">oxide</span>
        <span class="${badge({ variant: "secondary" })}">Language Book</span>
      </a>
      <div class="${sx(docsUi.navActions)}">
        <a href="../" class="${button({ variant: "outline", size: "sm" })}">Playground &amp; REPL</a>
        <button type="button" id="docs-theme-btn" class="${button({ variant: "ghost", size: "iconSm" })}" aria-label="Toggle theme"></button>
        <a href="https://github.com/ryuzcorp/oxide" target="_blank" rel="noreferrer" class="${button({ variant: "ghost", size: "sm" })}">GitHub</a>
      </div>
    </header>
    <div class="${sx(docsUi.body)}">
      <aside class="${sx(docsUi.sidebar)}">
        <input type="search" id="toc-filter" placeholder="Filter chapters…" class="${sx(docsUi.searchInput)}" aria-label="Filter chapters" />
        <nav id="toc-nav" class="${sx(docsUi.tocList)}">
          ${toc.map((t) => `<a href="#${esc(t.id)}" data-toc-id="${esc(t.id)}" class="${sx(docsUi.tocLink)}">${esc(t.label)}</a>`).join("")}
        </nav>
      </aside>
      <main id="docs-main" class="${sx(docsUi.main)}">
        <article class="${sx(docsUi.article)}">${html}</article>
      </main>
    </div>
  `;

  applyTheme(mode);

  document.getElementById("docs-theme-btn")?.addEventListener("click", () => {
    applyTheme(mode === "dark" ? "light" : "dark");
  });

  const filterInput = document.getElementById("toc-filter") as HTMLInputElement | null;
  filterInput?.addEventListener("input", () => {
    const q = filterInput.value.trim().toLowerCase();
    document.querySelectorAll<HTMLAnchorElement>("[data-toc-id]").forEach((a) => {
      const show = !q || (a.textContent ?? "").toLowerCase().includes(q);
      a.style.display = show ? "block" : "none";
    });
  });

  root.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement | null;
    const copyBtn = target?.closest<HTMLButtonElement>("[data-copy-snippet]");
    if (copyBtn) {
      const id = Number(copyBtn.dataset.copySnippet);
      navigator.clipboard?.writeText?.(codeSnippets[id] ?? "").then(() => {
        const prev = copyBtn.textContent;
        copyBtn.textContent = "Copied!";
        setTimeout(() => { copyBtn.textContent = prev; }, 1000);
      }).catch(() => {});
      return;
    }
    const tryBtn = target?.closest<HTMLButtonElement>("[data-try-snippet]");
    if (tryBtn) {
      const id = Number(tryBtn.dataset.trySnippet);
      try { localStorage.setItem(PREFILL_KEY, codeSnippets[id] ?? ""); } catch { /* ignore */ }
      window.location.href = "../";
    }
  });

  // Active section highlight in sidebar
  const mainEl = document.getElementById("docs-main");
  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>("[data-toc-id]"));
  const sections = toc.map((t) => document.getElementById(t.id)).filter((el): el is HTMLElement => Boolean(el));
  const updateActive = () => {
    const top = (mainEl?.scrollTop ?? 0) + 120;
    let activeId = toc[0]?.id ?? "";
    for (const s of sections) {
      if (s.offsetTop <= top) activeId = s.id;
    }
    for (const a of tocLinks) {
      const isAct = a.dataset.tocId === activeId;
      a.className = isAct ? sx(docsUi.tocLink, docsUi.tocLinkActive) : sx(docsUi.tocLink);
    }
  };
  mainEl?.addEventListener("scroll", updateActive, { passive: true });
  updateActive();
}

main();
