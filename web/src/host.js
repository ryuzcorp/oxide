// Minimal JS bridge for browser-only libraries that cannot be authored in .oxi:
// - StyleX + coatx compiled class/token lookup
// - oxide.wasm loader & invocations
// - ghostty-web canvas terminal lifecycle
// - DOM textarea selection/scroll & clipboard/splitter pointer capture
import * as stylex from "@stylexjs/stylex";
import { alert, alertDescription, alertTitle } from "coatx/alert";
import { badge } from "coatx/badge";
import { button } from "coatx/button";
import { buttonGroup } from "coatx/button-group";
import { empty, emptyDescription, emptyHeader, emptyTitle } from "coatx/empty";
import { kbd } from "coatx/kbd";
import { nativeSelect, nativeSelectIcon, nativeSelectWrapper } from "coatx/native-select";
import {
  navigationMenu,
  navigationMenuItem,
  navigationMenuLink,
  navigationMenuList,
} from "coatx/navigation-menu";
import {
  resizableHandle,
  resizableHandleGrip,
  resizablePanel,
  resizablePanelGroup,
} from "coatx/resizable";
import { scrollArea, scrollAreaViewport } from "coatx/scroll-area";
import { separator } from "coatx/separator";
import { tabsList, tabsPanel, tabsTab } from "coatx/tabs";
import { theme, themeVars } from "coatx/themes.stylex";
import { EXAMPLES } from "./examples";
import { OxideRuntime } from "./oxide";
import { OxideRepl } from "./repl";
import { ui } from "./styles.stylex";
import { getCoatxOverrides, oxideDarkSyntax, oxideLightSyntax } from "./theme.stylex";

let runtime = null;
let repl = null;
let editorCodeRef = "";
let splitVStyle = "";
let splitHStyle = "";

const sx = (...s) => stylex.props(...s).className ?? "";
const cx = (...parts) => parts.filter(Boolean).join(" ");

const CLS_MAP = {
  topbar: () => sx(ui.topbar),
  nav_group: () => sx(ui.navGroup),
  brand: () => sx(ui.brand),
  wordmark: () => sx(ui.wordmark),
  nav_root: () => cx(navigationMenu(), sx(ui.hideMobile)),
  nav_list: () => navigationMenuList(),
  nav_item: () => navigationMenuItem(),
  nav_link_active: () => cx(navigationMenuLink({ active: true }), sx(ui.navMenuLink, ui.navMenuLinkActive)),
  nav_link_idle: () => cx(navigationMenuLink({ active: false }), sx(ui.navMenuLink)),
  toolbar: () => sx(ui.toolbar),
  toolbar_actions: () => sx(ui.toolbarActions),
  btn_group: () => buttonGroup(),
  sep_v: () => cx(separator({ orientation: "vertical" }), sx(ui.sepNav)),
  select_wrap: () => nativeSelectWrapper(),
  select: () => cx(nativeSelect({ size: "sm" }), sx(ui.selectCompact)),
  select_icon: () => nativeSelectIcon(),
  btn_run: () => button({ variant: "default", size: "sm" }),
  btn_quiet: () => button({ variant: "ghost", size: "sm" }),
  btn_outline: () => button({ variant: "outline", size: "sm" }),
  btn_mini: () => cx(button({ variant: "ghost", size: "xs" }), sx(ui.replCmdBtn)),
  badge_secondary: () => badge({ variant: "secondary" }),
  badge_success: () => badge({ variant: "success" }),
  badge_error: () => badge({ variant: "destructive" }),
  empty_root: () => cx(empty(), sx(ui.emptyCompact)),
  empty_header: () => emptyHeader(),
  empty_title: () => emptyTitle(),
  empty_desc: () => emptyDescription(),
  scroll_area: () => cx(scrollArea(), sx(ui.scrollFill)),
  scroll_viewport: () => scrollAreaViewport(),
  workspace: () => sx(ui.workspace),
  upper_pane: () => cx(resizablePanelGroup({ direction: "horizontal" }), sx(ui.upperPane)),
  editor_pane: () => cx(resizablePanel(), sx(ui.pane, ui.editorPane)),
  result_pane: () => cx(resizablePanel(), sx(ui.pane, ui.resultPane)),
  repl_pane: () => cx(resizablePanel(), sx(ui.pane, ui.replPane)),
  splitter_v: () => cx(resizableHandle({ direction: "horizontal" }), sx(ui.splitterHitV)),
  splitter_v_drag: () => cx(resizableHandle({ direction: "horizontal", dragging: true }), sx(ui.splitterHitV, ui.splitterDragging)),
  splitter_h: () => cx(resizableHandle({ direction: "vertical" }), sx(ui.splitterHitH)),
  splitter_h_drag: () => cx(resizableHandle({ direction: "vertical", dragging: true }), sx(ui.splitterHitH, ui.splitterDragging)),
  grip_v: () => resizableHandleGrip({ direction: "horizontal" }),
  grip_h: () => resizableHandleGrip({ direction: "vertical" }),
  pane_header: () => sx(ui.paneHeader),
  pane_title: () => sx(ui.paneTitle),
  dot_oxide: () => sx(ui.dotOxide),
  dot_green: () => sx(ui.dotGreen),
  pane_meta: () => sx(ui.paneMeta),
  pane_meta_desktop: () => sx(ui.paneMeta, ui.hideMobile),
  pane_actions: () => sx(ui.paneActions),
  kbd: () => kbd(),
  editor_body: () => sx(ui.editorBody),
  gutter: () => sx(ui.gutter),
  gutter_line: () => sx(ui.gutterLine),
  gutter_active: () => sx(ui.gutterLineActive),
  gutter_err: () => sx(ui.gutterLineError),
  editor_stage: () => sx(ui.editorStage),
  highlight_layer: () => sx(ui.highlightLayer),
  editor_input: () => sx(ui.editorInput),
  tabs_list: () => cx(tabsList({ variant: "line" }), sx(ui.tabsListFlush)),
  tab_active: () => cx(tabsTab({ variant: "line", selected: true }), sx(ui.tabTriggerCompact)),
  tab_idle: () => cx(tabsTab({ variant: "line", selected: false }), sx(ui.tabTriggerCompact)),
  tab_badge: () => cx(badge({ variant: "destructive" }), sx(ui.tabBadge)),
  result_body: () => sx(ui.resultBody),
  panel_active: () => cx(tabsPanel(), sx(ui.panelActive)),
  panel_hidden: () => cx(tabsPanel(), sx(ui.panelHidden)),
  output_view: () => sx(ui.outputView),
  js_view: () => sx(ui.jsView),
  diag_list: () => sx(ui.diagList),
  diag_ok: () => alert({ variant: "success" }),
  diag_card: () => cx(alert({ variant: "destructive" }), sx(ui.diagClickable)),
  diag_header: () => sx(ui.diagHeader),
  diag_hint: () => sx(ui.diagHint),
  alert_title: () => alertTitle(),
  alert_desc: () => alertDescription(),
  muted: () => sx(ui.muted),
  ok_text: () => sx(ui.okText),
  err_text: () => sx(ui.errText),
  status_ok: () => sx(ui.statusHead, ui.okText),
  status_err: () => sx(ui.statusHead, ui.errText),
  test_row: () => sx(ui.testRow),
  test_err_detail: () => sx(ui.testErrDetail),
  test_summary_ok: () => sx(ui.testSummary, ui.okText),
  test_summary_err: () => sx(ui.testSummary, ui.errText),
  terminal_wrap: () => sx(ui.terminalWrap),
  tok_kw: () => sx(ui.tokKw),
  tok_ty: () => sx(ui.tokTy),
  tok_var: () => sx(ui.tokVar),
  tok_fn: () => sx(ui.tokFn),
  tok_str: () => sx(ui.tokStr),
  tok_interp: () => sx(ui.tokInterp),
  tok_num: () => sx(ui.tokNum),
  tok_bool: () => sx(ui.tokBool),
  tok_cmt: () => sx(ui.tokCmt),
  tok_op: () => sx(ui.tokOp),
};

export function cls(name) { return CLS_MAP[name]?.() ?? ""; }
export function tok_cls(kind) { return CLS_MAP[`tok_${kind}`]?.() ?? ""; }
export function app_class(mode) {
  return cx(theme(mode), stylex.props(ui.shell, mode === "dark" ? oxideDarkSyntax : oxideLightSyntax).className);
}
export function app_style(mode) {
  const vars = themeVars(getCoatxOverrides(mode));
  return vars ? Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";") : "";
}
export function set_code_ref(code) { editorCodeRef = String(code); return null; }
export function editor_flex_style() { return splitVStyle; }
export function upper_flex_style() { return splitHStyle; }

// Examples (raw .oxi files loaded by Vite ?raw)
export function example_count() { return EXAMPLES.length; }
export function example_id(i) { return EXAMPLES[i]?.id ?? "hello"; }
export function example_label(i) { return EXAMPLES[i]?.label ?? ""; }
export function example_desc(i) { return EXAMPLES[i]?.description ?? ""; }
export function example_code(id) { return (EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0]).code; }
export function default_code() {
  try {
    const prefill = localStorage.getItem("oxide.playground.prefill");
    if (prefill && prefill.trim()) {
      localStorage.removeItem("oxide.playground.prefill");
      return prefill;
    }
  } catch { /* ignore */ }
  return EXAMPLES[0].code;
}

// WASM bindings (returns raw JSON strings decoded in Oxide)
export function wasm_run(code) { return runtime ? JSON.stringify(runtime.run(String(code))) : "{}"; }
export function wasm_check(code) { return runtime ? JSON.stringify(runtime.check(String(code))) : "[]"; }
export function wasm_test(code) { return runtime ? JSON.stringify(runtime.test(String(code))) : "{}"; }
export function wasm_fmt(code) { return runtime ? JSON.stringify(runtime.format(String(code))) : "{}"; }
export function wasm_build_js(code) { return runtime ? JSON.stringify(runtime.buildJs(String(code))) : "{}"; }

export function system_theme() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
}
export function watch_system_theme(onChange) {
  if (typeof window === "undefined" || !window.matchMedia) return null;
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = (ev) => {
    const mode = ev.matches ? "dark" : "light";
    repl?.setTheme(mode);
    onChange(mode);
  };
  mq.addEventListener?.("change", handler);
  return null;
}

export function boot_runtime(initialTheme, onWasmReady, onWasmErr, onSession) {
  const container = document.getElementById("terminal-container");
  if (container) {
    OxideRepl.create(container, { getEditorCode: () => editorCodeRef, initialTheme, onSessionChange: onSession })
      .then((r) => { repl = r; if (runtime) r.setRuntime(runtime); })
      .catch((err) => {
        container.innerHTML = `<div class="${alert({ variant: "destructive" })}"><div class="${alertTitle()}">Failed to initialize ghostty-web</div><div class="${alertDescription()}">${String(err)}</div></div>`;
      });
  }
  OxideRuntime.load("./oxide.wasm")
    .then((rt) => { runtime = rt; repl?.setRuntime(rt); onWasmReady(`wasm · ${(rt.wasmBytes / 1024 / 1024).toFixed(1)} MB`); })
    .catch((err) => { repl?.setLoadError(String(err)); onWasmErr(String(err)); });
  return null;
}

export function repl_cmd(cmd) { if (repl) { repl.runCommand(String(cmd)); repl.focus(); } return null; }
export function repl_set_theme(mode) { repl?.setTheme(mode); return null; }

// Thin DOM primitives for textarea cursor, scroll sync, clipboard, and splitter drag
export function sel_start() { return document.getElementById("editor-input")?.selectionStart ?? 0; }
export function sel_end() { return document.getElementById("editor-input")?.selectionEnd ?? 0; }
export function set_editor_value_sel(val, start, end) {
  const ta = document.getElementById("editor-input");
  if (!ta) return null;
  ta.value = String(val);
  ta.setSelectionRange(start, end);
  sync_scroll();
  return null;
}
export function set_cursor_indicator(ln, col) {
  const el = document.getElementById("cursor-pos");
  if (el) el.textContent = `Ln ${ln}, Col ${col}`;
  const gt = document.getElementById("editor-gutter");
  if (gt) {
    const activeCls = cls("gutter_active");
    const idleCls = cls("gutter_line");
    const errCls = cls("gutter_err");
    for (let i = 0; i < gt.children.length; i++) {
      const child = gt.children[i];
      if (child.className === errCls) continue;
      const want = i + 1 === ln ? activeCls : idleCls;
      if (child.className !== want) child.className = want;
    }
  }
  return null;
}

export function jump_to_line_col(line, col) {
  const ta = document.getElementById("editor-input");
  if (!ta) return null;
  const lines = ta.value.split("\n");
  let offset = 0;
  for (let i = 0; i < Math.max(0, line - 1) && i < lines.length; i++) offset += lines[i].length + 1;
  offset += Math.max(0, col - 1);
  ta.focus();
  ta.setSelectionRange(offset, offset);
  ta.scrollTop = Math.max(0, (line - 4) * 22);
  set_cursor_indicator(line, col);
  sync_scroll();
  return null;
}
export function sync_scroll() {
  const ta = document.getElementById("editor-input");
  const hl = document.getElementById("highlight-layer");
  const gt = document.getElementById("editor-gutter");
  if (!ta) return null;
  if (hl) { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; }
  if (gt) { gt.scrollTop = ta.scrollTop; }
  return null;
}
export function copy_text(text, onDone, onReset) {
  navigator.clipboard?.writeText?.(String(text)).then(() => { onDone(); setTimeout(() => onReset?.(), 1000); }).catch(() => {});
  return null;
}
let fitRaf = 0;
function scheduleReplFit() {
  if (fitRaf) return;
  fitRaf = requestAnimationFrame(() => {
    fitRaf = 0;
    repl?.fit();
  });
}

export function reset_split_v() {
  splitVStyle = "";
  const e = document.getElementById("editor-pane");
  if (e) e.style.cssText = "";
  return null;
}

export function reset_split_h() {
  splitHStyle = "";
  const u = document.getElementById("upper-pane");
  if (u) u.style.cssText = "";
  scheduleReplFit();
  return null;
}

export function start_drag_v(ev) {
  const raw = ev?.raw;
  const s = document.getElementById("splitter-v");
  const u = document.getElementById("upper-pane");
  const e = document.getElementById("editor-pane");
  if (!raw || !s || !u || !e) return null;
  raw.preventDefault?.();
  try { s.setPointerCapture?.(raw.pointerId); } catch { /* ignore */ }
  s.className = cls("splitter_v_drag");
  const prevCursor = document.body.style.cursor;
  const prevSelect = document.body.style.userSelect;
  document.body.style.cursor = "col-resize";
  document.body.style.userSelect = "none";
  const move = (m) => {
    const r = u.getBoundingClientRect();
    if (r.width <= 0) return;
    const pct = Math.min(82, Math.max(18, ((m.clientX - r.left) / r.width) * 100));
    splitVStyle = `flex:0 0 ${pct.toFixed(2)}%`;
    e.style.cssText = splitVStyle;
  };
  const up = () => {
    s.className = cls("splitter_v");
    document.body.style.cursor = prevCursor;
    document.body.style.userSelect = prevSelect;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
  return null;
}

export function start_drag_h(ev) {
  const raw = ev?.raw;
  const s = document.getElementById("splitter-h");
  const u = document.getElementById("upper-pane");
  const w = document.getElementById("workspace");
  if (!raw || !s || !u || !w) return null;
  raw.preventDefault?.();
  try { s.setPointerCapture?.(raw.pointerId); } catch { /* ignore */ }
  s.className = cls("splitter_h_drag");
  const prevCursor = document.body.style.cursor;
  const prevSelect = document.body.style.userSelect;
  document.body.style.cursor = "row-resize";
  document.body.style.userSelect = "none";
  const move = (m) => {
    const r = w.getBoundingClientRect();
    if (r.height <= 0) return;
    const pct = Math.min(82, Math.max(22, ((m.clientY - r.top) / r.height) * 100));
    splitHStyle = `flex:0 0 ${pct.toFixed(2)}%`;
    u.style.cssText = splitHStyle;
    scheduleReplFit();
  };
  const up = () => {
    s.className = cls("splitter_h");
    document.body.style.cursor = prevCursor;
    document.body.style.userSelect = prevSelect;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    scheduleReplFit();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
  return null;
}
