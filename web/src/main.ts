import "./base.css";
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
import { theme, themeVars, type ThemeMode } from "coatx/themes.stylex";
import { EXAMPLES } from "./examples";
import { highlightJs, highlightOxide } from "./highlight";
import { OxideRuntime, type Diagnostic } from "./oxide";
import { OxideRepl } from "./repl";
import { ui } from "./styles.stylex";
import { getCoatxOverrides, oxideDarkSyntax, oxideLightSyntax } from "./theme.stylex";

// Enable StyleX live CSS hot-reload in dev mode.
if (import.meta.env.DEV) {
  // @ts-expect-error virtual module provided by @stylexjs/unplugin
  import("virtual:stylex:runtime");
}

const THEME_KEY = "oxide.theme.v1";

const SUN_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
const MOON_ICON = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg>`;

function qs<T extends Element>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

function sx(...styles: stylex.StyleXStyles[]): string {
  return stylex.props(...styles).className ?? "";
}

function joinCls(...parts: (string | undefined | false)[]): string {
  return parts.filter(Boolean).join(" ");
}

const appRoot = qs<HTMLElement>("#app");
const topbar = qs<HTMLElement>("#topbar");
const brand = qs<HTMLElement>("#brand");
const logo = qs<SVGElement>("#logo");
const wordmark = qs<HTMLElement>("#wordmark");
const domainBadge = qs<HTMLElement>("#domain-badge");
const versionBadge = qs<HTMLElement>("#version-badge");
const toolbar = qs<HTMLElement>("#toolbar");
const exampleSelectWrap = qs<HTMLElement>("#example-select-wrap");
const exampleSelect = qs<HTMLSelectElement>("#example-select");
const exampleSelectIcon = qs<HTMLElement>("#example-select-icon");
const btnRun = qs<HTMLButtonElement>("#btn-run");
const btnCheck = qs<HTMLButtonElement>("#btn-check");
const btnTest = qs<HTMLButtonElement>("#btn-test");
const btnFmt = qs<HTMLButtonElement>("#btn-fmt");
const btnCopy = qs<HTMLButtonElement>("#btn-copy-result");
const btnTheme = qs<HTMLButtonElement>("#btn-theme");
const statusGroup = qs<HTMLElement>("#status-group");
const wasmStatus = qs<HTMLElement>("#wasm-status");
const linkGithub = qs<HTMLElement>("#link-github");
const linkDocs = qs<HTMLElement>("#link-docs");
const workspace = qs<HTMLElement>("#workspace");
const upperPane = qs<HTMLElement>("#upper-pane");
const editorPane = qs<HTMLElement>("#editor-pane");
const editorHeader = qs<HTMLElement>("#editor-header");
const editorTitle = qs<HTMLElement>("#editor-title");
const editorDot = qs<HTMLElement>("#editor-dot");
const editorMeta = qs<HTMLElement>("#editor-meta");
const kbdRun = qs<HTMLElement>("#kbd-run");
const kbdFmt = qs<HTMLElement>("#kbd-fmt");
const editorBody = qs<HTMLElement>("#editor-body");
const editorGutter = qs<HTMLElement>("#editor-gutter");
const editorStage = qs<HTMLElement>("#editor-stage");
const highlightLayer = qs<HTMLElement>("#highlight-layer");
const highlightCode = qs<HTMLElement>("#highlight-code");
const editorInput = qs<HTMLTextAreaElement>("#editor-input");
const splitterV = qs<HTMLElement>("#splitter-v");
const resultPane = qs<HTMLElement>("#result-pane");
const resultHeader = qs<HTMLElement>("#result-header");
const resultTabs = qs<HTMLElement>("#result-tabs");
const resultActions = qs<HTMLElement>("#result-actions");
const resultBody = qs<HTMLElement>("#result-body");
const panelOutput = qs<HTMLElement>("#panel-output");
const panelDiagnostics = qs<HTMLElement>("#panel-diagnostics");
const panelJs = qs<HTMLElement>("#panel-js");
const outputView = qs<HTMLElement>("#output-view");
const diagList = qs<HTMLElement>("#diag-list");
const diagCount = qs<HTMLElement>("#diag-count");
const jsView = qs<HTMLElement>("#js-view");
const jsCode = qs<HTMLElement>("#js-code");
const runTiming = qs<HTMLElement>("#run-timing");
const splitterH = qs<HTMLElement>("#splitter-h");
const replPane = qs<HTMLElement>("#repl-pane");
const replHeader = qs<HTMLElement>("#repl-header");
const replTitle = qs<HTMLElement>("#repl-title");
const replDot = qs<HTMLElement>("#repl-dot");
const ghosttyBadge = qs<HTMLElement>("#ghostty-badge");
const replSessionMeta = qs<HTMLElement>("#repl-session-meta");
const replActions = qs<HTMLElement>("#repl-actions");
const termContainer = qs<HTMLElement>("#terminal-container");

let currentTheme: ThemeMode = loadInitialTheme();
let runtime: OxideRuntime | null = null;
let repl: OxideRepl | null = null;
let activeTab: "output" | "diagnostics" | "js" = "output";
let errorLines = new Set<number>();
let lastPlainOutput = "";
let lastJsOutput = "";
let lastDiags: Diagnostic[] = [];

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore storage errors
  }
  return "dark";
}

function applyTheme(mode: ThemeMode): void {
  currentTheme = mode;
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // ignore storage errors
  }
  const syntaxTheme = mode === "dark" ? oxideDarkSyntax : oxideLightSyntax;
  appRoot.className = joinCls(theme(mode), stylex.props(ui.shell, syntaxTheme).className);
  const overrides = themeVars(getCoatxOverrides(mode));
  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      appRoot.style.setProperty(k, v);
    }
  }
  btnTheme.innerHTML = mode === "dark" ? SUN_ICON : MOON_ICON;
  btnTheme.title = mode === "dark" ? "Switch to light theme" : "Switch to dark theme";
  repl?.setTheme(mode);
}

function applyStaticStyles(): void {
  topbar.className = sx(ui.topbar);
  brand.className = sx(ui.brand);
  logo.setAttribute("class", sx(ui.logo));
  wordmark.className = sx(ui.wordmark);
  domainBadge.className = joinCls(badge({ variant: "secondary" }), sx(ui.hideMobile));
  versionBadge.className = joinCls(badge({ variant: "outline" }), sx(ui.hideMobile));
  toolbar.className = sx(ui.toolbar);
  exampleSelectWrap.className = nativeSelectWrapper();
  exampleSelect.className = joinCls(nativeSelect({ size: "sm" }), sx(ui.selectCompact));
  exampleSelectIcon.className = nativeSelectIcon();
  btnRun.className = button({ variant: "default", size: "sm" });
  btnCheck.className = button({ variant: "outline", size: "sm" });
  btnTest.className = button({ variant: "outline", size: "sm" });
  btnFmt.className = button({ variant: "outline", size: "sm" });
  btnTheme.className = button({ variant: "ghost", size: "iconSm" });
  statusGroup.className = sx(ui.statusGroup);
  wasmStatus.className = badge({ variant: "secondary" });
  linkGithub.className = sx(ui.navLink);
  linkDocs.className = sx(ui.navLink);

  workspace.className = sx(ui.workspace);
  upperPane.className = joinCls(resizablePanelGroup({ direction: "horizontal" }), sx(ui.upperPane));
  editorPane.className = joinCls(resizablePanel(), sx(ui.pane, ui.editorPane));
  resultPane.className = joinCls(resizablePanel(), sx(ui.pane, ui.resultPane));
  replPane.className = joinCls(resizablePanel(), sx(ui.pane, ui.replPane));

  splitterV.className = joinCls(resizableHandle({ direction: "horizontal" }), sx(ui.splitterHitV));
  splitterV.innerHTML = `<span class="${resizableHandleGrip({ direction: "horizontal" })}"></span>`;
  splitterH.className = joinCls(resizableHandle({ direction: "vertical" }), sx(ui.splitterHitH));
  splitterH.innerHTML = `<span class="${resizableHandleGrip({ direction: "vertical" })}"></span>`;

  editorHeader.className = sx(ui.paneHeader);
  editorTitle.className = sx(ui.paneTitle);
  editorDot.className = sx(ui.dotOxide);
  editorMeta.className = sx(ui.paneMeta, ui.hideMobile);
  kbdRun.className = kbd();
  kbdFmt.className = kbd();
  editorBody.className = sx(ui.editorBody);
  editorGutter.className = sx(ui.gutter);
  editorStage.className = sx(ui.editorStage);
  highlightLayer.className = sx(ui.highlightLayer);
  editorInput.className = sx(ui.editorInput);

  resultHeader.className = sx(ui.paneHeader);
  resultTabs.className = joinCls(tabsList({ variant: "line" }), sx(ui.tabsListFlush));
  resultActions.className = sx(ui.paneActions);
  runTiming.className = sx(ui.paneMeta);
  btnCopy.className = joinCls(button({ variant: "ghost", size: "xs" }), sx(ui.replCmdBtn));
  resultBody.className = sx(ui.resultBody);
  outputView.className = sx(ui.outputView);
  diagList.className = sx(ui.diagList);
  diagCount.className = joinCls(badge({ variant: "destructive" }), sx(ui.tabBadge, ui.hidden));
  jsView.className = sx(ui.jsView);

  replHeader.className = sx(ui.paneHeader);
  replTitle.className = sx(ui.paneTitle);
  replDot.className = sx(ui.dotGreen);
  ghosttyBadge.className = badge({ variant: "secondary" });
  replSessionMeta.className = sx(ui.paneMeta, ui.hideMobile);
  replActions.className = sx(ui.paneActions);
  termContainer.className = sx(ui.terminalWrap);

  document.querySelectorAll<HTMLButtonElement>("[data-repl-cmd]").forEach((btn) => {
    btn.className = joinCls(button({ variant: "ghost", size: "xs" }), sx(ui.replCmdBtn));
  });

  applyTabStyles();
  applyTheme(currentTheme);
}

function applyTabStyles(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((btn) => {
    const isMatch = btn.dataset.tab === activeTab;
    btn.className = joinCls(
      tabsTab({ variant: "line", selected: isMatch }),
      sx(ui.tabTriggerCompact),
    );
    btn.setAttribute("aria-selected", String(isMatch));
  });
  panelOutput.className = joinCls(tabsPanel(), sx(activeTab === "output" ? ui.panelActive : ui.panelHidden));
  panelDiagnostics.className = joinCls(
    tabsPanel(),
    sx(activeTab === "diagnostics" ? ui.panelActive : ui.panelHidden),
  );
  panelJs.className = joinCls(tabsPanel(), sx(activeTab === "js" ? ui.panelActive : ui.panelHidden));
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function setButtonsEnabled(enabled: boolean): void {
  btnRun.disabled = !enabled;
  btnCheck.disabled = !enabled;
  btnTest.disabled = !enabled;
  btnFmt.disabled = !enabled;
}

function syncEditorView(): void {
  const code = editorInput.value;
  highlightCode.innerHTML = highlightOxide(code) + (code.endsWith("\n") ? " " : "");
  const lineCount = code.split("\n").length;
  const normalCls = sx(ui.gutterLine);
  const errCls = sx(ui.gutterLineError);
  let gutterHtml = "";
  for (let i = 1; i <= lineCount; i++) {
    gutterHtml += `<div class="${errorLines.has(i) ? errCls : normalCls}">${i}</div>`;
  }
  editorGutter.innerHTML = gutterHtml;
  syncScroll();
}

function syncScroll(): void {
  highlightLayer.scrollTop = editorInput.scrollTop;
  highlightLayer.scrollLeft = editorInput.scrollLeft;
  editorGutter.scrollTop = editorInput.scrollTop;
}

function setActiveTab(tab: "output" | "diagnostics" | "js"): void {
  activeTab = tab;
  applyTabStyles();
  if (tab === "js" && runtime) {
    refreshJsPreview();
  }
}

function renderDiagnostics(diags: Diagnostic[]): void {
  lastDiags = diags;
  errorLines = new Set(diags.map((d) => d.line));
  syncEditorView();

  if (diags.length === 0) {
    diagCount.className = joinCls(badge({ variant: "destructive" }), sx(ui.tabBadge, ui.hidden));
    diagCount.textContent = "0";
    diagList.innerHTML = `<div class="${alert({ variant: "success" })}"><div class="${alertTitle()}">No errors</div><div class="${alertDescription()}">Types, effects, exhaustiveness, and refinements verified.</div></div>`;
    return;
  }

  diagCount.className = joinCls(badge({ variant: "destructive" }), sx(ui.tabBadge));
  diagCount.textContent = String(diags.length);
  diagList.innerHTML = "";
  for (const d of diags) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = joinCls(alert({ variant: "destructive" }), sx(ui.diagClickable));
    card.innerHTML = `
      <div class="${sx(ui.diagHeader)}">
        <span class="${badge({ variant: "destructive" })}">${esc(d.code)}</span>
        <span class="${sx(ui.muted)}">${esc(d.file)}:${d.line}:${d.col}</span>
      </div>
      <div class="${alertTitle()}">${esc(d.message)}</div>
      ${d.hint ? `<div class="${sx(ui.diagHint)}">hint: ${esc(d.hint)}</div>` : ""}
    `;
    card.addEventListener("click", () => jumpToLineCol(d.line, d.col));
    diagList.appendChild(card);
  }
}

function jumpToLineCol(line: number, col: number): void {
  const lines = editorInput.value.split("\n");
  let offset = 0;
  for (let i = 0; i < Math.max(0, line - 1) && i < lines.length; i++) {
    offset += lines[i].length + 1;
  }
  offset += Math.max(0, col - 1);
  editorInput.focus();
  editorInput.setSelectionRange(offset, offset);
  editorInput.scrollTop = Math.max(0, (line - 4) * 20.15);
  syncScroll();
}

function refreshJsPreview(): void {
  if (!runtime) return;
  const res = runtime.buildJs(editorInput.value);
  if (!res.ok) {
    lastJsOutput = "";
    jsCode.innerHTML = `<span class="${sx(ui.errText)}">Cannot emit JS — fix ${res.diagnostics.length} diagnostic(s) first.</span>`;
    renderDiagnostics(res.diagnostics);
    return;
  }
  lastJsOutput = res.code;
  jsCode.innerHTML = highlightJs(res.code);
}

function doRun(): void {
  if (!runtime) return;
  const res = runtime.run(editorInput.value);
  renderDiagnostics(res.diagnostics);
  runTiming.textContent = `${res.elapsedMs.toFixed(1)} ms`;

  if (!res.ok && res.diagnostics.length > 0) {
    lastPlainOutput = res.diagnostics.map((d) => `${d.code}: ${d.message}`).join("\n");
    outputView.innerHTML = `<span class="${sx(ui.errText)}">Check failed (${res.diagnostics.length} error${res.diagnostics.length === 1 ? "" : "s"}). See Diagnostics tab.</span>`;
    setActiveTab("diagnostics");
    return;
  }

  let html = "";
  let plain = "";
  if (res.ok) {
    html += `<span class="${sx(ui.statusHead, ui.okText)}">● exit 0</span>\n`;
  } else {
    html += `<span class="${sx(ui.statusHead, ui.errText)}">● cause[${esc(res.errorKind || "error")}]</span>\n`;
  }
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

  lastPlainOutput = plain;
  outputView.innerHTML = html;
  setActiveTab("output");
}

function doCheck(): void {
  if (!runtime) return;
  const t0 = performance.now();
  const diags = runtime.check(editorInput.value);
  const dt = performance.now() - t0;
  runTiming.textContent = `${dt.toFixed(1)} ms`;
  renderDiagnostics(diags);
  if (diags.length === 0) {
    outputView.innerHTML = `<span class="${sx(ui.okText)}">ok: checked 1 file (0 errors)</span>`;
    lastPlainOutput = "ok: checked 1 file (0 errors)";
    setActiveTab("output");
  } else {
    setActiveTab("diagnostics");
  }
}

function doTest(): void {
  if (!runtime) return;
  const res = runtime.test(editorInput.value);
  renderDiagnostics(res.diagnostics);
  runTiming.textContent = `${res.elapsedMs.toFixed(1)} ms`;

  if (res.diagnostics.length > 0) {
    setActiveTab("diagnostics");
    return;
  }

  if (res.results.length === 0) {
    outputView.innerHTML = `<span class="${sx(ui.muted)}">No top-level test "..." blocks found.</span>`;
    lastPlainOutput = "No tests found.";
    setActiveTab("output");
    return;
  }

  let html = "";
  const plainLines: string[] = [];
  for (const t of res.results) {
    if (t.ok) {
      html += `<div class="${sx(ui.testRow)}"><span class="${sx(ui.okText)}">PASS</span><span>${esc(t.name)}</span><span class="${sx(ui.muted)}">:${t.line}</span></div>`;
      plainLines.push(`PASS ${t.name}`);
    } else {
      html += `<div class="${sx(ui.testRow)}"><span class="${sx(ui.errText)}">FAIL</span><span>${esc(t.name)}</span><span class="${sx(ui.muted)}">:${t.line}</span></div>`;
      html += `<div class="${sx(ui.testErrDetail)}">${esc(t.error)}</div>`;
      plainLines.push(`FAIL ${t.name} — ${t.error}`);
    }
  }
  const summary = `${res.passed} passed, ${res.failed} failed`;
  html += `<div class="${sx(ui.testSummary, res.failed === 0 ? ui.okText : ui.errText)}">${esc(summary)}</div>`;
  plainLines.push(`\n${summary}`);
  lastPlainOutput = plainLines.join("\n");
  outputView.innerHTML = html;
  setActiveTab("output");
}

function doFormat(): void {
  if (!runtime) return;
  const res = runtime.format(editorInput.value);
  renderDiagnostics(res.diagnostics);
  if (!res.ok) {
    setActiveTab("diagnostics");
    return;
  }
  const { selectionStart, selectionEnd, scrollTop } = editorInput;
  editorInput.value = res.code;
  editorInput.setSelectionRange(
    Math.min(selectionStart, res.code.length),
    Math.min(selectionEnd, res.code.length),
  );
  editorInput.scrollTop = scrollTop;
  syncEditorView();
}

function handleEditorKeydown(e: KeyboardEvent): void {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    doRun();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
    e.preventDefault();
    doFormat();
    return;
  }
  if (e.key === "Tab") {
    e.preventDefault();
    const start = editorInput.selectionStart;
    const end = editorInput.selectionEnd;
    const val = editorInput.value;
    if (e.shiftKey) {
      const lineStart = val.lastIndexOf("\n", start - 1) + 1;
      if (val.slice(lineStart, lineStart + 2) === "  ") {
        editorInput.value = val.slice(0, lineStart) + val.slice(lineStart + 2);
        editorInput.setSelectionRange(Math.max(lineStart, start - 2), Math.max(lineStart, end - 2));
        syncEditorView();
      }
    } else {
      editorInput.value = val.slice(0, start) + "  " + val.slice(end);
      editorInput.setSelectionRange(start + 2, start + 2);
      syncEditorView();
    }
    return;
  }
  if (e.key === "Enter") {
    const start = editorInput.selectionStart;
    const val = editorInput.value;
    const lineStart = val.lastIndexOf("\n", start - 1) + 1;
    const curLine = val.slice(lineStart, start);
    const indent = curLine.match(/^ */)?.[0] ?? "";
    const extra = curLine.trimEnd().endsWith("{") ? "  " : "";
    if (indent || extra) {
      e.preventDefault();
      const insert = "\n" + indent + extra;
      editorInput.value = val.slice(0, start) + insert + val.slice(editorInput.selectionEnd);
      const nextPos = start + insert.length;
      editorInput.setSelectionRange(nextPos, nextPos);
      syncEditorView();
    }
  }
}

function setupSplitters(): void {
  splitterV.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    splitterV.setPointerCapture(e.pointerId);
    splitterV.className = joinCls(
      resizableHandle({ direction: "horizontal", dragging: true }),
      sx(ui.splitterHitV),
    );
    const onMove = (ev: PointerEvent) => {
      const rect = upperPane.getBoundingClientRect();
      const pct = Math.min(80, Math.max(20, ((ev.clientX - rect.left) / rect.width) * 100));
      editorPane.style.flexBasis = `${pct}%`;
    };
    const onUp = () => {
      splitterV.className = joinCls(
        resizableHandle({ direction: "horizontal", dragging: false }),
        sx(ui.splitterHitV),
      );
      splitterV.removeEventListener("pointermove", onMove);
      splitterV.removeEventListener("pointerup", onUp);
    };
    splitterV.addEventListener("pointermove", onMove);
    splitterV.addEventListener("pointerup", onUp);
  });

  splitterH.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    splitterH.setPointerCapture(e.pointerId);
    splitterH.className = joinCls(
      resizableHandle({ direction: "vertical", dragging: true }),
      sx(ui.splitterHitH),
    );
    const onMove = (ev: PointerEvent) => {
      const rect = workspace.getBoundingClientRect();
      const pct = Math.min(80, Math.max(25, ((ev.clientY - rect.top) / rect.height) * 100));
      upperPane.style.flex = `0 0 ${pct}%`;
      repl?.fit();
    };
    const onUp = () => {
      splitterH.className = joinCls(
        resizableHandle({ direction: "vertical", dragging: false }),
        sx(ui.splitterHitH),
      );
      splitterH.removeEventListener("pointermove", onMove);
      splitterH.removeEventListener("pointerup", onUp);
      repl?.fit();
    };
    splitterH.addEventListener("pointermove", onMove);
    splitterH.addEventListener("pointerup", onUp);
  });
}

async function main(): Promise<void> {
  applyStaticStyles();

  for (const ex of EXAMPLES) {
    const opt = document.createElement("option");
    opt.value = ex.id;
    opt.textContent = ex.label;
    opt.title = ex.description;
    exampleSelect.appendChild(opt);
  }
  editorInput.value = EXAMPLES[0].code;
  syncEditorView();
  setButtonsEnabled(false);

  exampleSelect.addEventListener("change", () => {
    const ex = EXAMPLES.find((x) => x.id === exampleSelect.value);
    if (!ex) return;
    editorInput.value = ex.code;
    errorLines.clear();
    syncEditorView();
    if (activeTab === "js") refreshJsPreview();
    if (runtime) doRun();
  });

  editorInput.addEventListener("input", () => {
    syncEditorView();
    if (activeTab === "js" && runtime) refreshJsPreview();
  });
  editorInput.addEventListener("scroll", syncScroll);
  editorInput.addEventListener("keydown", handleEditorKeydown);

  btnRun.addEventListener("click", doRun);
  btnCheck.addEventListener("click", doCheck);
  btnTest.addEventListener("click", doTest);
  btnFmt.addEventListener("click", doFormat);
  btnTheme.addEventListener("click", () => {
    applyTheme(currentTheme === "dark" ? "light" : "dark");
  });

  btnCopy.addEventListener("click", async () => {
    const text =
      activeTab === "js"
        ? lastJsOutput
        : activeTab === "diagnostics"
          ? JSON.stringify(lastDiags, null, 2)
          : lastPlainOutput;
    try {
      await navigator.clipboard.writeText(text);
      const prev = btnCopy.textContent;
      btnCopy.textContent = "Copied!";
      setTimeout(() => {
        btnCopy.textContent = prev;
      }, 1000);
    } catch {
      // ignore clipboard errors
    }
  });

  document.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveTab(btn.dataset.tab as "output" | "diagnostics" | "js");
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-repl-cmd]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cmd = btn.dataset.replCmd;
      if (cmd && repl) {
        repl.runCommand(cmd);
        repl.focus();
      }
    });
  });

  setupSplitters();

  const [replRes, rtRes] = await Promise.allSettled([
    OxideRepl.create(termContainer, {
      getEditorCode: () => editorInput.value,
      initialTheme: currentTheme,
      onSessionChange: (defsCount, stmtsCount) => {
        replSessionMeta.textContent = `${defsCount} def${defsCount === 1 ? "" : "s"} · ${stmtsCount} let${stmtsCount === 1 ? "" : "s"}`;
      },
    }),
    OxideRuntime.load("./oxide.wasm"),
  ]);

  if (replRes.status === "fulfilled") {
    repl = replRes.value;
  } else {
    termContainer.innerHTML = `<div class="${alert({ variant: "destructive" })}"><div class="${alertTitle()}">Failed to initialize ghostty-web</div><div class="${alertDescription()}">${esc(String(replRes.reason))}</div></div>`;
  }

  if (rtRes.status === "fulfilled") {
    runtime = rtRes.value;
    setButtonsEnabled(true);
    wasmStatus.className = badge({ variant: "success" });
    wasmStatus.textContent = `wasm · ${(runtime.wasmBytes / 1024 / 1024).toFixed(1)} MB`;
    repl?.setRuntime(runtime);
    doRun();
  } else {
    const msg = String(rtRes.reason);
    wasmStatus.className = badge({ variant: "destructive" });
    wasmStatus.textContent = "wasm failed";
    outputView.innerHTML = `<span class="${sx(ui.errText)}">Failed to load oxide.wasm: ${esc(msg)}</span>`;
    repl?.setLoadError(msg);
  }
}

main();
