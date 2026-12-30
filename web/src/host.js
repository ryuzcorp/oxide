import * as stylex from "@stylexjs/stylex";
import { alert, alertDescription, alertTitle } from "coatx/alert";
import { badge } from "coatx/badge";
import { button } from "coatx/button";
import { kbd } from "coatx/kbd";
import { nativeSelect, nativeSelectIcon, nativeSelectWrapper } from "coatx/native-select";
import {
  resizableHandle,
  resizableHandleGrip,
  resizablePanel,
  resizablePanelGroup,
} from "coatx/resizable";
import { tabsList, tabsPanel, tabsTab } from "coatx/tabs";
import { theme, themeVars } from "coatx/themes.stylex";
import { EXAMPLES } from "./examples";
import { highlightJs, highlightOxide } from "./highlight";
import { OxideRuntime } from "./oxide";
import { OxideRepl } from "./repl";
import { ui } from "./styles.stylex";
import { getCoatxOverrides, oxideDarkSyntax, oxideLightSyntax } from "./theme.stylex";

let runtime = null;
let repl = null;
let editorCodeRef = "";
let splitVStyle = "";
let splitHStyle = "";
let lastCopiedPayload = { output: "", js: "", diags: "[]" };

export function editor_flex_style() { return splitVStyle; }
export function upper_flex_style() { return splitHStyle; }

const SUN_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l1.41 1.41"/></svg>`;
const MOON_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg>`;
const LOGO_SVG = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="flex:0 0 auto;display:block"><rect x="2" y="2" width="20" height="20" rx="5" fill="#f97316" fill-opacity="0.16" stroke="#f97316" stroke-width="1.6"/><path d="M7.5 8.5l4 3.5-4 3.5M13 15.5h3.5" fill="none" stroke="#fb923c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CHEVRON_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`;

const sx = (...s) => stylex.props(...s).className ?? "";
const cx = (...parts) => parts.filter(Boolean).join(" ");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function set_code_ref(code) {
  editorCodeRef = String(code);
  return null;
}

export function logo_svg() { return LOGO_SVG; }
export function chevron_svg() { return CHEVRON_SVG; }
export function theme_icon_svg(mode) { return mode === "dark" ? SUN_SVG : MOON_SVG; }

// Theme & StyleX/coatx class helpers
export function app_class(mode) {
  const syn = mode === "dark" ? oxideDarkSyntax : oxideLightSyntax;
  return cx(theme(mode), stylex.props(ui.shell, syn).className);
}

export function app_style(mode) {
  const vars = themeVars(getCoatxOverrides(mode));
  if (!vars) return "";
  return Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(";");
}

export function cls(name) {
  switch (name) {
    case "topbar": return sx(ui.topbar);
    case "brand": return sx(ui.brand);
    case "wordmark": return sx(ui.wordmark);
    case "domain": return cx(badge({ variant: "secondary" }), sx(ui.hideMobile));
    case "version": return cx(badge({ variant: "outline" }), sx(ui.hideMobile));
    case "toolbar": return sx(ui.toolbar);
    case "select_wrap": return nativeSelectWrapper();
    case "select": return cx(nativeSelect({ size: "sm" }), sx(ui.selectCompact));
    case "select_icon": return nativeSelectIcon();
    case "btn_run": return button({ variant: "default", size: "sm" });
    case "btn_outline": return button({ variant: "outline", size: "sm" });
    case "btn_theme": return button({ variant: "ghost", size: "iconSm" });
    case "btn_mini": return cx(button({ variant: "ghost", size: "xs" }), sx(ui.replCmdBtn));
    case "status_group": return sx(ui.statusGroup);
    case "badge_secondary": return badge({ variant: "secondary" });
    case "badge_success": return badge({ variant: "success" });
    case "badge_error": return badge({ variant: "destructive" });
    case "nav_link": return sx(ui.navLink);
    case "workspace": return sx(ui.workspace);
    case "upper_pane": return cx(resizablePanelGroup({ direction: "horizontal" }), sx(ui.upperPane));
    case "editor_pane": return cx(resizablePanel(), sx(ui.pane, ui.editorPane));
    case "result_pane": return cx(resizablePanel(), sx(ui.pane, ui.resultPane));
    case "repl_pane": return cx(resizablePanel(), sx(ui.pane, ui.replPane));
    case "splitter_v": return cx(resizableHandle({ direction: "horizontal" }), sx(ui.splitterHitV));
    case "splitter_v_drag": return cx(resizableHandle({ direction: "horizontal", dragging: true }), sx(ui.splitterHitV));
    case "splitter_h": return cx(resizableHandle({ direction: "vertical" }), sx(ui.splitterHitH));
    case "splitter_h_drag": return cx(resizableHandle({ direction: "vertical", dragging: true }), sx(ui.splitterHitH));
    case "grip_v": return resizableHandleGrip({ direction: "horizontal" });
    case "grip_h": return resizableHandleGrip({ direction: "vertical" });
    case "pane_header": return sx(ui.paneHeader);
    case "pane_title": return sx(ui.paneTitle);
    case "dot_oxide": return sx(ui.dotOxide);
    case "dot_green": return sx(ui.dotGreen);
    case "pane_meta": return sx(ui.paneMeta);
    case "pane_meta_desktop": return sx(ui.paneMeta, ui.hideMobile);
    case "pane_actions": return sx(ui.paneActions);
    case "kbd": return kbd();
    case "editor_body": return sx(ui.editorBody);
    case "gutter": return sx(ui.gutter);
    case "editor_stage": return sx(ui.editorStage);
    case "highlight_layer": return sx(ui.highlightLayer);
    case "editor_input": return sx(ui.editorInput);
    case "tabs_list": return cx(tabsList({ variant: "line" }), sx(ui.tabsListFlush));
    case "tab_active": return cx(tabsTab({ variant: "line", selected: true }), sx(ui.tabTriggerCompact));
    case "tab_idle": return cx(tabsTab({ variant: "line", selected: false }), sx(ui.tabTriggerCompact));
    case "tab_badge": return cx(badge({ variant: "destructive" }), sx(ui.tabBadge));
    case "result_body": return sx(ui.resultBody);
    case "panel_active": return cx(tabsPanel(), sx(ui.panelActive));
    case "panel_hidden": return cx(tabsPanel(), sx(ui.panelHidden));
    case "output_view": return sx(ui.outputView);
    case "js_view": return sx(ui.jsView);
    case "diag_list": return sx(ui.diagList);
    case "terminal_wrap": return sx(ui.terminalWrap);
    default: return "";
  }
}

// Examples
export function example_count() { return EXAMPLES.length; }
export function example_id(i) { return EXAMPLES[i]?.id ?? "hello"; }
export function example_label(i) { return EXAMPLES[i]?.label ?? ""; }
export function example_code(id) {
  return (EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0]).code;
}
export function default_code() { return EXAMPLES[0].code; }

export function examples_options_html(selectedId) {
  return EXAMPLES.map(
    (ex) => `<option value="${esc(ex.id)}" title="${esc(ex.description)}"${ex.id === selectedId ? " selected" : ""}>${esc(ex.label)}</option>`,
  ).join("");
}

// Rendering helpers
export function render_gutter_html(code, diagJson) {
  let errLines = new Set();
  try {
    const diags = JSON.parse(diagJson || "[]");
    errLines = new Set(diags.map((d) => d.line));
  } catch { /* ignore */ }
  const count = String(code).split("\n").length;
  const normal = sx(ui.gutterLine);
  const err = sx(ui.gutterLineError);
  let html = "";
  for (let i = 1; i <= count; i++) {
    html += `<div class="${errLines.has(i) ? err : normal}">${i}</div>`;
  }
  return html;
}

export function render_oxide_html(code) {
  return highlightOxide(String(code)) + (String(code).endsWith("\n") ? " " : "");
}

export function render_js_html(js) {
  return highlightJs(String(js));
}

export function render_diag_list_html(diagJson) {
  let diags = [];
  try { diags = JSON.parse(diagJson || "[]"); } catch { /* ignore */ }
  if (diags.length === 0) {
    return `<div class="${alert({ variant: "success" })}"><div class="${alertTitle()}">No errors</div><div class="${alertDescription()}">Types, effects, exhaustiveness, and refinements verified.</div></div>`;
  }
  return diags
    .map((d) => {
      const hint = d.hint ? `<div class="${sx(ui.diagHint)}">hint: ${esc(d.hint)}</div>` : "";
      return `<button type="button" data-jump-line="${d.line}" data-jump-col="${d.col}" class="${cx(alert({ variant: "destructive" }), sx(ui.diagClickable))}"><div class="${sx(ui.diagHeader)}"><span class="${badge({ variant: "destructive" })}">${esc(d.code)}</span><span class="${sx(ui.muted)}">${esc(d.file)}:${d.line}:${d.col}</span></div><div class="${alertTitle()}">${esc(d.message)}</div>${hint}</button>`;
    })
    .join("");
}

export function bind_diag_jumps() {
  const root = document.getElementById("diag-list");
  if (!root || root.__oxBound) return null;
  root.__oxBound = true;
  root.addEventListener("click", (ev) => {
    const card = ev.target?.closest?.("[data-jump-line]");
    if (!card) return;
    const line = Number(card.getAttribute("data-jump-line") || "1");
    const col = Number(card.getAttribute("data-jump-col") || "1");
    jump_to_line_col(line, col);
  });
  return null;
}

export function jump_to_line_col(line, col) {
  const ta = document.getElementById("editor-input");
  if (!ta) return null;
  const lines = ta.value.split("\n");
  let offset = 0;
  for (let i = 0; i < Math.max(0, line - 1) && i < lines.length; i++) {
    offset += lines[i].length + 1;
  }
  offset += Math.max(0, col - 1);
  ta.focus();
  ta.setSelectionRange(offset, offset);
  ta.scrollTop = Math.max(0, (line - 4) * 20.15);
  sync_scroll();
  return null;
}

export function sync_scroll() {
  const ta = document.getElementById("editor-input");
  const hl = document.getElementById("highlight-layer");
  const gt = document.getElementById("editor-gutter");
  if (!ta) return null;
  if (hl) {
    hl.scrollTop = ta.scrollTop;
    hl.scrollLeft = ta.scrollLeft;
  }
  if (gt) {
    gt.scrollTop = ta.scrollTop;
  }
  return null;
}

export function handle_editor_key(ev, onRun, onFormat, onCodeChange) {
  const raw = ev?.raw;
  const ta = document.getElementById("editor-input");
  if (!raw || !ta) return null;
  if ((raw.ctrlKey || raw.metaKey) && raw.key === "Enter") {
    raw.preventDefault();
    onRun();
    return null;
  }
  if ((raw.ctrlKey || raw.metaKey) && raw.shiftKey && raw.key.toLowerCase() === "f") {
    raw.preventDefault();
    onFormat();
    return null;
  }
  if (raw.key === "Tab") {
    raw.preventDefault();
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = ta.value;
    if (raw.shiftKey) {
      const lineStart = val.lastIndexOf("\n", start - 1) + 1;
      if (val.slice(lineStart, lineStart + 2) === "  ") {
        ta.value = val.slice(0, lineStart) + val.slice(lineStart + 2);
        ta.setSelectionRange(Math.max(lineStart, start - 2), Math.max(lineStart, end - 2));
        onCodeChange(ta.value);
      }
    } else {
      ta.value = val.slice(0, start) + "  " + val.slice(end);
      ta.setSelectionRange(start + 2, start + 2);
      onCodeChange(ta.value);
    }
    return null;
  }
  if (raw.key === "Enter") {
    const start = ta.selectionStart;
    const val = ta.value;
    const lineStart = val.lastIndexOf("\n", start - 1) + 1;
    const curLine = val.slice(lineStart, start);
    const indent = curLine.match(/^ */)?.[0] ?? "";
    const extra = curLine.trimEnd().endsWith("{") ? "  " : "";
    if (indent || extra) {
      raw.preventDefault();
      const insert = "\n" + indent + extra;
      ta.value = val.slice(0, start) + insert + val.slice(ta.selectionEnd);
      const nextPos = start + insert.length;
      ta.setSelectionRange(nextPos, nextPos);
      onCodeChange(ta.value);
    }
  }
  return null;
}

// WASM runtime bridge
export function boot_runtime(initialTheme, onWasmReady, onWasmErr, onSession) {
  const container = document.getElementById("terminal-container");
  if (container) {
    OxideRepl.create(container, {
      getEditorCode: () => editorCodeRef,
      initialTheme,
      onSessionChange: (d, s) => onSession(`${d} def${d === 1 ? "" : "s"} · ${s} let${s === 1 ? "" : "s"}`),
    })
      .then((r) => {
        repl = r;
        if (runtime) r.setRuntime(runtime);
      })
      .catch((err) => {
        if (container) {
          container.innerHTML = `<div class="${alert({ variant: "destructive" })}"><div class="${alertTitle()}">Failed to initialize ghostty-web</div><div class="${alertDescription()}">${esc(String(err))}</div></div>`;
        }
      });
  }

  OxideRuntime.load("./oxide.wasm")
    .then((rt) => {
      runtime = rt;
      if (repl) repl.setRuntime(rt);
      onWasmReady(`wasm · ${(rt.wasmBytes / 1024 / 1024).toFixed(1)} MB`);
    })
    .catch((err) => {
      const msg = String(err);
      if (repl) repl.setLoadError(msg);
      onWasmErr(msg);
    });
  return null;
}

export function repl_cmd(cmd) {
  if (repl) {
    repl.runCommand(String(cmd));
    repl.focus();
  }
  return null;
}

export function repl_set_theme(mode) {
  if (repl) repl.setTheme(mode);
  return null;
}

function buildRunHtml(res) {
  let html = res.ok
    ? `<span class="${sx(ui.statusHead, ui.okText)}">● exit 0</span>\n`
    : `<span class="${sx(ui.statusHead, ui.errText)}">● cause[${esc(res.errorKind || "error")}]</span>\n`;
  let plain = "";
  if (res.stdout) {
    html += esc(res.stdout);
    plain += res.stdout;
  }
  if (res.stderr) {
    html += `<span class="${sx(ui.errText)}">${esc(res.stderr)}</span>`;
    plain += res.stderr;
  }
  if (!res.ok && res.error) {
    const line = `cause[${res.errorKind}]: ${res.error}`;
    html += `${res.stdout && !res.stdout.endsWith("\n") ? "\n" : ""}<span class="${sx(ui.errText)}">${esc(line)}</span>\n`;
    plain += (plain && !plain.endsWith("\n") ? "\n" : "") + line;
  }
  if (!res.stdout && !res.stderr && res.ok) {
    html += `<span class="${sx(ui.muted)}">(no output)</span>`;
  }
  lastCopiedPayload.output = plain;
  return html;
}

export function exec_run(code) {
  if (!runtime) return JSON.stringify({ html: "", diags: "[]", count: 0, timing: "", openDiag: false });
  const res = runtime.run(String(code));
  const diagsJson = JSON.stringify(res.diagnostics, null, 2);
  lastCopiedPayload.diags = diagsJson;
  if (!res.ok && res.diagnostics.length > 0) {
    lastCopiedPayload.output = res.diagnostics.map((d) => `${d.code}: ${d.message}`).join("\n");
    return JSON.stringify({
      html: `<span class="${sx(ui.errText)}">Check failed (${res.diagnostics.length} error${res.diagnostics.length === 1 ? "" : "s"}). See Diagnostics tab.</span>`,
      diags: diagsJson,
      count: res.diagnostics.length,
      timing: `${res.elapsedMs.toFixed(1)} ms`,
      openDiag: true,
    });
  }
  return JSON.stringify({
    html: buildRunHtml(res),
    diags: diagsJson,
    count: res.diagnostics.length,
    timing: `${res.elapsedMs.toFixed(1)} ms`,
    openDiag: false,
  });
}

export function exec_check(code) {
  if (!runtime) return JSON.stringify({ html: "", diags: "[]", count: 0, timing: "", openDiag: false });
  const t0 = performance.now();
  const diags = runtime.check(String(code));
  const dt = performance.now() - t0;
  const diagsJson = JSON.stringify(diags, null, 2);
  lastCopiedPayload.diags = diagsJson;
  if (diags.length === 0) {
    lastCopiedPayload.output = "ok: checked 1 file (0 errors)";
    return JSON.stringify({
      html: `<span class="${sx(ui.okText)}">ok: checked 1 file (0 errors)</span>`,
      diags: diagsJson,
      count: 0,
      timing: `${dt.toFixed(1)} ms`,
      openDiag: false,
    });
  }
  return JSON.stringify({
    html: `<span class="${sx(ui.errText)}">Check failed (${diags.length} error${diags.length === 1 ? "" : "s"}). See Diagnostics tab.</span>`,
    diags: diagsJson,
    count: diags.length,
    timing: `${dt.toFixed(1)} ms`,
    openDiag: true,
  });
}

export function exec_test(code) {
  if (!runtime) return JSON.stringify({ html: "", diags: "[]", count: 0, timing: "", openDiag: false });
  const res = runtime.test(String(code));
  const diagsJson = JSON.stringify(res.diagnostics, null, 2);
  lastCopiedPayload.diags = diagsJson;
  if (res.diagnostics.length > 0) {
    return JSON.stringify({
      html: "",
      diags: diagsJson,
      count: res.diagnostics.length,
      timing: `${res.elapsedMs.toFixed(1)} ms`,
      openDiag: true,
    });
  }
  if (res.results.length === 0) {
    lastCopiedPayload.output = "No tests found.";
    return JSON.stringify({
      html: `<span class="${sx(ui.muted)}">No top-level test "..." blocks found.</span>`,
      diags: diagsJson,
      count: 0,
      timing: `${res.elapsedMs.toFixed(1)} ms`,
      openDiag: false,
    });
  }
  let html = "";
  const plain = [];
  for (const t of res.results) {
    if (t.ok) {
      html += `<div class="${sx(ui.testRow)}"><span class="${sx(ui.okText)}">PASS</span><span>${esc(t.name)}</span><span class="${sx(ui.muted)}">:${t.line}</span></div>`;
      plain.push(`PASS ${t.name}`);
    } else {
      html += `<div class="${sx(ui.testRow)}"><span class="${sx(ui.errText)}">FAIL</span><span>${esc(t.name)}</span><span class="${sx(ui.muted)}">:${t.line}</span></div>`;
      html += `<div class="${sx(ui.testErrDetail)}">${esc(t.error)}</div>`;
      plain.push(`FAIL ${t.name} — ${t.error}`);
    }
  }
  const summary = `${res.passed} passed, ${res.failed} failed`;
  html += `<div class="${sx(ui.testSummary, res.failed === 0 ? ui.okText : ui.errText)}">${esc(summary)}</div>`;
  plain.push(`\n${summary}`);
  lastCopiedPayload.output = plain.join("\n");
  return JSON.stringify({
    html,
    diags: diagsJson,
    count: 0,
    timing: `${res.elapsedMs.toFixed(1)} ms`,
    openDiag: false,
  });
}

export function exec_fmt(code) {
  if (!runtime) return JSON.stringify({ ok: false, code: String(code), diags: "[]", count: 0 });
  const res = runtime.format(String(code));
  const diagsJson = JSON.stringify(res.diagnostics, null, 2);
  lastCopiedPayload.diags = diagsJson;
  return JSON.stringify({ ok: res.ok, code: res.code, diags: diagsJson, count: res.diagnostics.length });
}

export function exec_build_js(code) {
  if (!runtime) return JSON.stringify({ html: `<span class="${sx(ui.muted)}">ES module output appears here.</span>`, diags: "[]", count: 0 });
  const res = runtime.buildJs(String(code));
  const diagsJson = JSON.stringify(res.diagnostics, null, 2);
  lastCopiedPayload.diags = diagsJson;
  if (!res.ok) {
    lastCopiedPayload.js = "";
    return JSON.stringify({
      html: `<span class="${sx(ui.errText)}">Cannot emit JS — fix ${res.diagnostics.length} diagnostic(s) first.</span>`,
      diags: diagsJson,
      count: res.diagnostics.length,
    });
  }
  lastCopiedPayload.js = res.code;
  return JSON.stringify({ html: render_js_html(res.code), diags: diagsJson, count: 0 });
}

export function json_str(json, key, fallback) {
  try {
    const obj = JSON.parse(json || "{}");
    const v = obj[key];
    return v == null ? fallback : String(v);
  } catch { return fallback; }
}

export function json_num(json, key) {
  try { return Number(JSON.parse(json || "{}")[key] ?? 0); } catch { return 0; }
}

export function json_bool(json, key) {
  try { return Boolean(JSON.parse(json || "{}")[key]); } catch { return false; }
}

export function copy_active(tab, onDone, onReset) {
  const text = tab === "js" ? lastCopiedPayload.js : tab === "diagnostics" ? lastCopiedPayload.diags : lastCopiedPayload.output;
  navigator.clipboard?.writeText?.(text).then(() => {
    onDone();
    setTimeout(() => onReset?.(), 1000);
  }).catch(() => {});
  return null;
}

export function start_drag_v(ev) {
  const raw = ev?.raw;
  const splitter = document.getElementById("splitter-v");
  const upper = document.getElementById("upper-pane");
  const editor = document.getElementById("editor-pane");
  if (!raw || !splitter || !upper || !editor) return null;
  raw.preventDefault();
  splitter.setPointerCapture?.(raw.pointerId);
  splitter.className = cls("splitter_v_drag");
  const onMove = (me) => {
    const rect = upper.getBoundingClientRect();
    const pct = Math.min(80, Math.max(20, ((me.clientX - rect.left) / rect.width) * 100));
    splitVStyle = `flex-basis:${pct}%`;
    editor.style.flexBasis = `${pct}%`;
  };
  const onUp = () => {
    splitter.className = cls("splitter_v");
    splitter.removeEventListener("pointermove", onMove);
    splitter.removeEventListener("pointerup", onUp);
  };
  splitter.addEventListener("pointermove", onMove);
  splitter.addEventListener("pointerup", onUp);
  return null;
}

export function start_drag_h(ev) {
  const raw = ev?.raw;
  const splitter = document.getElementById("splitter-h");
  const upper = document.getElementById("upper-pane");
  const ws = document.getElementById("workspace");
  if (!raw || !splitter || !upper || !ws) return null;
  raw.preventDefault();
  splitter.setPointerCapture?.(raw.pointerId);
  splitter.className = cls("splitter_h_drag");
  const onMove = (me) => {
    const rect = ws.getBoundingClientRect();
    const pct = Math.min(80, Math.max(25, ((me.clientY - rect.top) / rect.height) * 100));
    splitHStyle = `flex:0 0 ${pct}%`;
    upper.style.flex = `0 0 ${pct}%`;
    repl?.fit();
  };
  const onUp = () => {
    splitter.className = cls("splitter_h");
    splitter.removeEventListener("pointermove", onMove);
    splitter.removeEventListener("pointerup", onUp);
    repl?.fit();
  };
  splitter.addEventListener("pointermove", onMove);
  splitter.addEventListener("pointerup", onUp);
  return null;
}

export function after_render() {
  bind_diag_jumps();
  sync_scroll();
  return null;
}
