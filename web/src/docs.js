import "./base.css";
import * as stylex from "@stylexjs/stylex";
import { badge } from "coatx/badge";
import { button } from "coatx/button";
import { buttonGroup } from "coatx/button-group";
import { input } from "coatx/input";
import {
  navigationMenu,
  navigationMenuItem,
  navigationMenuLink,
  navigationMenuList,
} from "coatx/navigation-menu";
import { separator } from "coatx/separator";
import { theme, themeVars } from "coatx/themes.stylex";
import docsMd from "../../DOCS.md?raw";
import { docsUi } from "./docs.stylex";
import { js_html, oxide_html } from "./highlight.js";
import { ui } from "./styles.stylex";
import { getCoatxOverrides, oxideDarkSyntax, oxideLightSyntax } from "./theme.stylex";

if (import.meta.env.DEV) {
  import("virtual:stylex:runtime");
}

const THEME_KEY = "oxide.theme.v1";
const PREFILL_KEY = "oxide.playground.prefill";

const SUN_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l1.41 1.41"/></svg>`;
const MOON_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg>`;
const LOGO_SVG = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="flex:0 0 auto;display:block"><rect x="2" y="2" width="20" height="20" rx="5" fill="#f97316" fill-opacity="0.16" stroke="#f97316" stroke-width="1.6"/><path d="M7.5 8.5l4 3.5-4 3.5M13 15.5h3.5" fill="none" stroke="#fb923c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const sx = (...s) => stylex.props(...s).className ?? "";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/`[^`]*`/g, (m) => m.slice(1, -1))
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const TOK_MAP = {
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
const tokCls = (k) => TOK_MAP[k]?.() ?? "";

function renderInline(raw) {
  const parts = [];
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\*[^*]+\*)/g;
  let last = 0;
  let m;
  while ((m = tokenRe.exec(raw)) !== null) {
    if (m.index > last) parts.push(esc(raw.slice(last, m.index)));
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
  if (last < raw.length) parts.push(esc(raw.slice(last)));
  return parts.join("");
}

const codeSnippets = [];

function parseMarkdown(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  const toc = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const fence = /^```(\w*)/.exec(line);
    if (fence) {
      const lang = fence[1] || "text";
      const buf = [];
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
        `<div class="${sx(docsUi.codeWrap)}"><div class="${sx(docsUi.codeHead)}"><span>${esc(lang === "gleam" ? "oxi" : lang)}</span><div class="${buttonGroup()}">${tryBtn}<button type="button" data-copy-snippet="${snippetId}" class="${button({ variant: "ghost", size: "xs" })}">Copy</button></div></div><pre class="${sx(docsUi.pre)}"><code>${highlighted}</code></pre></div>`,
      );
      continue;
    }

    if (!line.trim()) { i++; continue; }
    if (/^---+$/.test(line.trim())) { out.push(`<hr class="${sx(docsUi.hr)}" />`); i++; continue; }

    const hm = /^(#{1,4})\s+(.+)$/.exec(line);
    if (hm) {
      const level = hm[1].length;
      const rawText = hm[2].trim();
      const id = slugify(rawText);
      const clsMap = { 1: docsUi.h1, 2: docsUi.h2, 3: docsUi.h3, 4: docsUi.h4 };
      if (level === 2 && rawText !== "Table of Contents") {
        toc.push({ id, label: rawText.replace(/`/g, "") });
      }
      out.push(`<h${level} id="${esc(id)}" class="${sx(clsMap[level])}">${renderInline(rawText)}</h${level}>`);
      i++;
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && /^\|?[\s:|-]+\|/.test(lines[i + 1])) {
      const splitRow = (r) => r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes("|")) { rows.push(splitRow(lines[i])); i++; }
      out.push(
        `<div class="${sx(docsUi.tableWrap)}"><table class="${sx(docsUi.table)}"><thead><tr>${headers.map((h) => `<th class="${sx(docsUi.th)}">${renderInline(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td class="${sx(docsUi.td)}">${renderInline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`,
      );
      continue;
    }

    if (line.startsWith(">")) {
      const qbuf = [];
      while (i < lines.length && lines[i].startsWith(">")) { qbuf.push(lines[i].replace(/^>\s?/, "")); i++; }
      out.push(`<blockquote class="${sx(docsUi.blockquote)}">${qbuf.map(renderInline).join("<br />")}</blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const ordered = /^\d+\.\s+/.test(line);
      const items = [];
      while (i < lines.length && (/^[-*]\s+/.test(lines[i]) || /^\d+\.\s+/.test(lines[i]))) {
        items.push(lines[i].replace(/^(?:[-*]|\d+\.)\s+/, ""));
        i++;
      }
      const tag = ordered ? "ol" : "ul";
      out.push(`<${tag} class="${sx(docsUi.ul)}">${items.map((it) => `<li class="${sx(docsUi.li)}">${renderInline(it)}</li>`).join("")}</${tag}>`);
      continue;
    }

    const pbuf = [];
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

function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch { /* ignore */ }
  return "dark";
}

function main() {
  const root = document.getElementById("docs-app");
  if (!root) return;

  let mode = loadTheme();
  const { html, toc } = parseMarkdown(docsMd);

  const applyTheme = (m) => {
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
      <div style="display:flex;align-items:center;gap:0.75rem">
        <a href="../" class="${sx(docsUi.brand)}">
          ${LOGO_SVG}
          <span class="${sx(docsUi.wordmark)}">oxide</span>
          <span class="${badge({ variant: "outline" })}">v0.1</span>
        </a>
        <div class="${separator({ orientation: "vertical" })}" style="height:1.25rem;min-height:1.25rem;align-self:center"></div>
        <nav class="${navigationMenu()}" aria-label="Primary">
          <ul class="${navigationMenuList()}">
            <li class="${navigationMenuItem()}"><a href="../" class="${navigationMenuLink({ active: false })}" style="flex-direction:row;height:2rem;padding:0.25rem 0.625rem;font-size:0.75rem;background:transparent">Playground</a></li>
            <li class="${navigationMenuItem()}"><a href="./" aria-current="page" class="${navigationMenuLink({ active: true })}" style="flex-direction:row;height:2rem;padding:0.25rem 0.625rem;font-size:0.75rem">Docs</a></li>
            <li class="${navigationMenuItem()}"><a href="https://github.com/ryuzcorp/oxide" target="_blank" rel="noreferrer" class="${navigationMenuLink({ active: false })}" style="flex-direction:row;height:2rem;padding:0.25rem 0.625rem;font-size:0.75rem;background:transparent">GitHub</a></li>
          </ul>
        </nav>
      </div>
      <div class="${sx(docsUi.navActions)}">
        <span class="${badge({ variant: "secondary" })}">Language Book</span>
        <button type="button" id="docs-theme-btn" class="${button({ variant: "ghost", size: "iconSm" })}" aria-label="Toggle theme"></button>
      </div>
    </header>
    <div class="${sx(docsUi.body)}">
      <aside class="${sx(docsUi.sidebar)}">
        <input type="search" id="toc-filter" placeholder="Filter chapters…" class="${input()}" aria-label="Filter chapters" />
        <div class="${separator({ orientation: "horizontal" })}"></div>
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

  const filterInput = document.getElementById("toc-filter");
  filterInput?.addEventListener("input", () => {
    const q = filterInput.value.trim().toLowerCase();
    document.querySelectorAll("[data-toc-id]").forEach((a) => {
      a.style.display = !q || (a.textContent ?? "").toLowerCase().includes(q) ? "block" : "none";
    });
  });

  root.addEventListener("click", (ev) => {
    const copyBtn = ev.target?.closest?.("[data-copy-snippet]");
    if (copyBtn) {
      const id = Number(copyBtn.dataset.copySnippet);
      navigator.clipboard?.writeText?.(codeSnippets[id] ?? "").then(() => {
        const prev = copyBtn.textContent;
        copyBtn.textContent = "Copied!";
        setTimeout(() => { copyBtn.textContent = prev; }, 1000);
      }).catch(() => {});
      return;
    }
    const tryBtn = ev.target?.closest?.("[data-try-snippet]");
    if (tryBtn) {
      const id = Number(tryBtn.dataset.trySnippet);
      try { localStorage.setItem(PREFILL_KEY, codeSnippets[id] ?? ""); } catch { /* ignore */ }
      window.location.href = "../";
    }
  });

  const mainEl = document.getElementById("docs-main");
  const tocLinks = Array.from(document.querySelectorAll("[data-toc-id]"));
  const sections = toc.map((t) => document.getElementById(t.id)).filter(Boolean);
  const updateActive = () => {
    const top = (mainEl?.scrollTop ?? 0) + 120;
    let activeId = toc[0]?.id ?? "";
    for (const s of sections) {
      if (s.offsetTop <= top) activeId = s.id;
    }
    for (const a of tocLinks) {
      a.className = a.dataset.tocId === activeId ? sx(docsUi.tocLink, docsUi.tocLinkActive) : sx(docsUi.tocLink);
    }
  };
  mainEl?.addEventListener("scroll", updateActive, { passive: true });
  updateActive();
}

main();
