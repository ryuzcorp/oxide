import "./styles.css";
import { EXAMPLES } from "./examples";
import { highlightJs, highlightOxide } from "./highlight";
import { OxideRuntime, type Diagnostic } from "./oxide";
import { OxideRepl } from "./repl";

function qs<T extends HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

const exampleSelect = qs<HTMLSelectElement>("#example-select");
const btnRun = qs<HTMLButtonElement>("#btn-run");
const btnCheck = qs<HTMLButtonElement>("#btn-check");
const btnTest = qs<HTMLButtonElement>("#btn-test");
const btnFmt = qs<HTMLButtonElement>("#btn-fmt");
const btnCopy = qs<HTMLButtonElement>("#btn-copy-result");
const wasmStatus = qs<HTMLElement>("#wasm-status");
const editorInput = qs<HTMLTextAreaElement>("#editor-input");
const editorGutter = qs<HTMLElement>("#editor-gutter");
const highlightLayer = qs<HTMLElement>("#highlight-layer");
const highlightCode = qs<HTMLElement>("#highlight-code");
const outputView = qs<HTMLElement>("#output-view");
const diagList = qs<HTMLElement>("#diag-list");
const diagCount = qs<HTMLElement>("#diag-count");
const jsCode = qs<HTMLElement>("#js-code");
const runTiming = qs<HTMLElement>("#run-timing");
const replSessionMeta = qs<HTMLElement>("#repl-session-meta");
const termContainer = qs<HTMLElement>("#terminal-container");
const upperPane = qs<HTMLElement>("#upper-pane");
const editorPane = qs<HTMLElement>("#editor-pane");
const splitterV = qs<HTMLElement>("#splitter-v");
const splitterH = qs<HTMLElement>("#splitter-h");

let runtime: OxideRuntime | null = null;
let repl: OxideRepl | null = null;
let activeTab: "output" | "diagnostics" | "js" = "output";
let errorLines = new Set<number>();
let lastPlainOutput = "";
let lastJsOutput = "";
let lastDiags: Diagnostic[] = [];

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
  // Append trailing newline so the pre height matches textarea scrollHeight on empty last line
  highlightCode.innerHTML = highlightOxide(code) + (code.endsWith("\n") ? " " : "");
  const lineCount = code.split("\n").length;
  let gutterHtml = "";
  for (let i = 1; i <= lineCount; i++) {
    const cls = errorLines.has(i) ? "gutter-line has-error" : "gutter-line";
    gutterHtml += `<div class="${cls}">${i}</div>`;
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
  document.querySelectorAll<HTMLButtonElement>(".tab").forEach((btn) => {
    const isMatch = btn.dataset.tab === tab;
    btn.classList.toggle("active", isMatch);
    btn.setAttribute("aria-selected", String(isMatch));
  });
  document.querySelectorAll<HTMLElement>(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `panel-${tab}`);
  });
  if (tab === "js" && runtime) {
    refreshJsPreview();
  }
}

function renderDiagnostics(diags: Diagnostic[]): void {
  lastDiags = diags;
  errorLines = new Set(diags.map((d) => d.line));
  syncEditorView();

  if (diags.length === 0) {
    diagCount.classList.add("hidden");
    diagCount.textContent = "0";
    diagList.innerHTML = `<div class="diag-card ok">ok: no errors — types, effects, exhaustiveness, and refinements verified.</div>`;
    return;
  }

  diagCount.classList.remove("hidden");
  diagCount.textContent = String(diags.length);
  diagList.innerHTML = "";
  for (const d of diags) {
    const card = document.createElement("div");
    card.className = "diag-card";
    card.innerHTML = `
      <div class="diag-top">
        <span class="diag-code">${esc(d.code)}</span>
        <span class="diag-loc">${esc(d.file)}:${d.line}:${d.col}</span>
      </div>
      <div class="diag-msg">${esc(d.message)}</div>
      ${d.hint ? `<div class="diag-hint">hint: ${esc(d.hint)}</div>` : ""}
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
  const targetTop = Math.max(0, (line - 4) * 20.15);
  editorInput.scrollTop = targetTop;
  syncScroll();
}

function refreshJsPreview(): void {
  if (!runtime) return;
  const res = runtime.buildJs(editorInput.value);
  if (!res.ok) {
    lastJsOutput = "";
    jsCode.innerHTML = `<span class="out-err">Cannot emit JS — fix ${res.diagnostics.length} diagnostic(s) first.</span>`;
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
    outputView.innerHTML = `<span class="out-err">Check failed (${res.diagnostics.length} error${res.diagnostics.length === 1 ? "" : "s"}). See Diagnostics tab.</span>`;
    setActiveTab("diagnostics");
    return;
  }

  let html = "";
  let plain = "";
  if (res.ok) {
    html += `<span class="out-head out-ok">● exit 0</span>\n`;
  } else {
    html += `<span class="out-head out-err">● cause[${esc(res.errorKind || "error")}]</span>\n`;
  }
  if (res.stdout) {
    html += esc(res.stdout);
    plain += res.stdout;
  }
  if (res.stderr) {
    html += `<span class="out-err">${esc(res.stderr)}</span>`;
    plain += res.stderr;
  }
  if (!res.ok && res.error) {
    const line = `cause[${res.errorKind}]: ${res.error}`;
    html += `${res.stdout && !res.stdout.endsWith("\n") ? "\n" : ""}<span class="out-err">${esc(line)}</span>\n`;
    plain += (plain && !plain.endsWith("\n") ? "\n" : "") + line;
  }
  if (!res.stdout && !res.stderr && res.ok) {
    html += `<span class="muted">(no output)</span>`;
  }

  lastPlainOutput = plain;
  outputView.innerHTML = html;
  setActiveTab("output");
  if (activeTab === "js") refreshJsPreview();
}

function doCheck(): void {
  if (!runtime) return;
  const t0 = performance.now();
  const diags = runtime.check(editorInput.value);
  const dt = performance.now() - t0;
  runTiming.textContent = `${dt.toFixed(1)} ms`;
  renderDiagnostics(diags);
  if (diags.length === 0) {
    outputView.innerHTML = `<span class="out-ok">ok: checked 1 file (0 errors)</span>`;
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
    outputView.innerHTML = `<span class="muted">No top-level test "..." blocks found.</span>`;
    lastPlainOutput = "No tests found.";
    setActiveTab("output");
    return;
  }

  let html = "";
  const plainLines: string[] = [];
  for (const t of res.results) {
    if (t.ok) {
      html += `<div class="test-row"><span class="test-pass">PASS</span><span>${esc(t.name)}</span><span class="muted">:${t.line}</span></div>`;
      plainLines.push(`PASS ${t.name}`);
    } else {
      html += `<div class="test-row"><span class="test-fail">FAIL</span><span>${esc(t.name)}</span><span class="muted">:${t.line}</span></div>`;
      html += `<div class="out-err" style="padding-left:40px">${esc(t.error)}</div>`;
      plainLines.push(`FAIL ${t.name} — ${t.error}`);
    }
  }
  const summary = `\n${res.passed} passed, ${res.failed} failed`;
  html += `<div class="${res.failed === 0 ? "out-ok" : "out-err"}" style="margin-top:8px">${esc(summary.trim())}</div>`;
  plainLines.push(summary);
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

// Editor keyboard ergonomics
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

// Splitters
function setupSplitters(): void {
  splitterV.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    splitterV.setPointerCapture(e.pointerId);
    splitterV.classList.add("dragging");
    const onMove = (ev: PointerEvent) => {
      const rect = upperPane.getBoundingClientRect();
      const pct = Math.min(80, Math.max(20, ((ev.clientX - rect.left) / rect.width) * 100));
      editorPane.style.flex = `0 0 ${pct}%`;
    };
    const onUp = () => {
      splitterV.classList.remove("dragging");
      splitterV.removeEventListener("pointermove", onMove);
      splitterV.removeEventListener("pointerup", onUp);
    };
    splitterV.addEventListener("pointermove", onMove);
    splitterV.addEventListener("pointerup", onUp);
  });

  splitterH.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    splitterH.setPointerCapture(e.pointerId);
    splitterH.classList.add("dragging");
    const workspace = upperPane.parentElement!;
    const onMove = (ev: PointerEvent) => {
      const rect = workspace.getBoundingClientRect();
      const pct = Math.min(80, Math.max(25, ((ev.clientY - rect.top) / rect.height) * 100));
      upperPane.style.flex = `0 0 ${pct}%`;
      repl?.fit();
    };
    const onUp = () => {
      splitterH.classList.remove("dragging");
      splitterH.removeEventListener("pointermove", onMove);
      splitterH.removeEventListener("pointerup", onUp);
      repl?.fit();
    };
    splitterH.addEventListener("pointermove", onMove);
    splitterH.addEventListener("pointerup", onUp);
  });
}

// Bootstrap
async function main(): Promise<void> {
  // Populate examples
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
      // ignore clipboard errors in insecure contexts
    }
  });

  document.querySelectorAll<HTMLButtonElement>(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab as "output" | "diagnostics" | "js";
      setActiveTab(tab);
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

  // Initialize ghostty-web REPL + oxide.wasm in parallel
  const [replRes, rtRes] = await Promise.allSettled([
    OxideRepl.create(termContainer, {
      getEditorCode: () => editorInput.value,
      onSessionChange: (defsCount, stmtsCount) => {
        replSessionMeta.textContent = `${defsCount} def${defsCount === 1 ? "" : "s"} · ${stmtsCount} let${stmtsCount === 1 ? "" : "s"}`;
      },
    }),
    OxideRuntime.load("./oxide.wasm"),
  ]);

  if (replRes.status === "fulfilled") {
    repl = replRes.value;
  } else {
    termContainer.innerHTML = `<div style="padding:12px;color:#f87171;font-family:var(--mono)">Failed to initialize ghostty-web: ${esc(String(replRes.reason))}</div>`;
  }

  if (rtRes.status === "fulfilled") {
    runtime = rtRes.value;
    setButtonsEnabled(true);
    wasmStatus.className = "wasm-badge ready";
    wasmStatus.textContent = `wasm ready · ${(runtime.wasmBytes / 1024 / 1024).toFixed(1)} MB`;
    repl?.setRuntime(runtime);
    doRun();
  } else {
    const msg = String(rtRes.reason);
    wasmStatus.className = "wasm-badge error";
    wasmStatus.textContent = "wasm failed";
    outputView.innerHTML = `<span class="out-err">Failed to load oxide.wasm: ${esc(msg)}</span>`;
    repl?.setLoadError(msg);
  }
}

main();
