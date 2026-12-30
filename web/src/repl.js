// Thin ghostty-web terminal adapter; all prompts, ANSI formatting, line editing,
// balance checking, def extraction, and command parsing live in `repl_core.oxi`.
import { FitAddon, init, Terminal } from "ghostty-web";
import {
  extract_top_level_defs,
  fmt_cause,
  fmt_check_ok,
  fmt_empty_session,
  fmt_eval_status,
  fmt_load_error,
  fmt_loaded,
  fmt_muted_line,
  fmt_no_defs,
  fmt_ready,
  fmt_red_line,
  fmt_redraw,
  fmt_run_ok,
  fmt_section_header,
  fmt_session_reset,
  fmt_unknown_cmd,
  fmt_wasm_error,
  format_diag_ansi,
  format_session_meta,
  is_meta_command,
  line_delete_left,
  line_delete_right,
  line_insert,
  meta_command_arg,
  meta_command_name,
  needs_more_input,
  prompt_cont,
  prompt_main,
  repl_banner,
  repl_help_text,
  repl_version_line,
  tail_lines,
  word_start_left,
  wrap_js_snippet,
} from "./repl_core.js";

const HISTORY_KEY = "oxide.repl.history.v1";
const MAX_HISTORY = 200;

const TERM_THEMES = {
  dark: {
    background: "#0e1115",
    foreground: "#e4e7ee",
    cursor: "#f97316",
    cursorAccent: "#0e1115",
    selectionBackground: "#2c3548",
    black: "#181b22", red: "#f87171", green: "#34d399", yellow: "#fbbf24",
    blue: "#60a5fa", magenta: "#c084fc", cyan: "#67e8f9", white: "#e4e7ee",
    brightBlack: "#636c82", brightRed: "#fca5a5", brightGreen: "#6ee7b7", brightYellow: "#fde68a",
    brightBlue: "#93c5fd", brightMagenta: "#d8b4fe", brightCyan: "#a5f3fc", brightWhite: "#f8fafc",
  },
  light: {
    background: "#ffffff",
    foreground: "#18181b",
    cursor: "#ea580c",
    cursorAccent: "#ffffff",
    selectionBackground: "#fed7aa",
    black: "#18181b", red: "#dc2626", green: "#059669", yellow: "#b45309",
    blue: "#2563eb", magenta: "#7c3aed", cyan: "#0891b2", white: "#e4e4e7",
    brightBlack: "#71717a", brightRed: "#ef4444", brightGreen: "#10b981", brightYellow: "#d97706",
    brightBlue: "#3b82f6", brightMagenta: "#8b5cf6", brightCyan: "#06b6d4", brightWhite: "#ffffff",
  },
};

export class OxideRepl {
  constructor(term, fitAddon, hooks) {
    this.term = term;
    this.fitAddon = fitAddon;
    this.hooks = hooks;
    this.runtime = null;
    this.defs = "";
    this.stmts = "";
    this.line = "";
    this.cursor = 0;
    this.pending = "";
    this.history = this.loadHistory();
    this.historyIdx = -1;
    this.draftLine = "";
    this.busy = false;
  }

  static async create(container, hooks) {
    await init();
    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: "bar",
      fontSize: 13,
      fontFamily: '"JetBrains Mono", "Fira Code", "Berkeley Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
      theme: TERM_THEMES[hooks.initialTheme ?? "dark"],
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(container);
    try { fitAddon.fit(); } catch { /* ignore */ }
    fitAddon.observeResize();

    const repl = new OxideRepl(term, fitAddon, hooks);
    term.writeln(repl_banner());
    term.onData((data) => repl.handleData(data));
    return repl;
  }

  setRuntime(runtime) {
    this.runtime = runtime;
    this.term.writeln(fmt_ready((runtime.wasmBytes / 1024 / 1024).toFixed(2)));
    this.prompt();
  }
  setLoadError(err) { this.term.writeln(fmt_load_error(String(err))); }
  setTheme(mode) { this.term.options.theme = TERM_THEMES[mode] ?? TERM_THEMES.dark; }
  fit() { try { this.fitAddon.fit(); } catch { /* ignore transient zero-size drags */ } }
  focus() { this.term.focus(); }

  runCommand(cmd) {
    if (!this.runtime) return;
    this.term.write(`\r\x1b[2K${prompt_main()}${cmd}\r\n`);
    this.line = ""; this.cursor = 0; this.pending = "";
    this.submitLine(cmd);
  }

  notifySession() { this.hooks.onSessionChange?.(format_session_meta(this.defs, this.stmts)); }
  prompt() { this.term.write(this.pending ? prompt_cont() : prompt_main()); }
  redrawLine() { this.term.write(fmt_redraw(Boolean(this.pending), this.line, this.cursor)); }

  writeLines(text, fmt) {
    if (!text) return;
    for (const ln of text.replace(/\r?\n$/, "").split(/\r?\n/)) {
      this.term.writeln(fmt ? fmt(ln) : ln);
    }
  }

  writeDiagnostics(diags) {
    for (const d of diags) {
      this.term.writeln(format_diag_ansi(d.code, d.message, d.file, d.line, d.col, d.hint || ""));
    }
  }

  loadHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch { return []; }
  }

  pushHistory(entry) {
    const trimmed = entry.trim();
    if (!trimmed) return;
    if (this.history[this.history.length - 1] !== trimmed) {
      this.history = [...this.history, trimmed].slice(-MAX_HISTORY);
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(this.history)); } catch { /* ignore */ }
    }
    this.historyIdx = -1;
    this.draftLine = "";
  }

  handleData(data) {
    if (!this.runtime || this.busy) return;
    for (let i = 0; i < data.length; ) {
      if (data[i] === "\x1b") {
        if (data.startsWith("\x1b[A", i)) { this.historyMove(-1); i += 3; continue; }
        if (data.startsWith("\x1b[B", i)) { this.historyMove(1); i += 3; continue; }
        if (data.startsWith("\x1b[C", i)) { if (this.cursor < this.line.length) { this.cursor++; this.term.write("\x1b[C"); } i += 3; continue; }
        if (data.startsWith("\x1b[D", i)) { if (this.cursor > 0) { this.cursor--; this.term.write("\x1b[D"); } i += 3; continue; }
        if (data.startsWith("\x1b[H", i) || data.startsWith("\x1bOH", i)) { this.cursor = 0; this.redrawLine(); i += 3; continue; }
        if (data.startsWith("\x1b[F", i) || data.startsWith("\x1bOF", i)) { this.cursor = this.line.length; this.redrawLine(); i += 3; continue; }
        if (data.startsWith("\x1b[3~", i)) { this.line = line_delete_right(this.line, this.cursor); this.redrawLine(); i += 4; continue; }
        i++;
        if (data[i] === "[") { i++; while (i < data.length && data[i] >= "0" && data[i] <= "?") i++; while (i < data.length && data[i] >= " " && data[i] <= "/") i++; if (i < data.length) i++; }
        continue;
      }
      const ch = data[i++];
      if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && data[i] === "\n") i++;
        const entered = this.line;
        this.term.write("\r\n");
        this.line = ""; this.cursor = 0;
        this.submitLine(entered);
      } else if (ch === "\x7f" || ch === "\b") {
        if (this.cursor > 0) { this.line = line_delete_left(this.line, this.cursor); this.cursor--; this.redrawLine(); }
      } else if (ch === "\x03") {
        this.term.write("^C\r\n"); this.line = ""; this.cursor = 0; this.pending = ""; this.historyIdx = -1; this.prompt();
      } else if (ch === "\x0c") { this.term.write("\x1b[2J\x1b[H"); this.redrawLine(); }
      else if (ch === "\x01") { this.cursor = 0; this.redrawLine(); }
      else if (ch === "\x05") { this.cursor = this.line.length; this.redrawLine(); }
      else if (ch === "\x15") { this.line = this.line.slice(this.cursor); this.cursor = 0; this.redrawLine(); }
      else if (ch === "\x0b") { this.line = this.line.slice(0, this.cursor); this.redrawLine(); }
      else if (ch === "\x17") {
        const p = word_start_left(this.line, this.cursor);
        this.line = this.line.slice(0, p) + this.line.slice(this.cursor);
        this.cursor = p;
        this.redrawLine();
      } else if (ch === "\t") { this.insertText("  "); }
      else if (ch >= " ") { this.insertText(ch); }
    }
  }

  insertText(text) {
    this.line = line_insert(this.line, this.cursor, text);
    this.cursor += text.length;
    if (this.cursor === this.line.length) this.term.write(text);
    else this.redrawLine();
  }

  historyMove(delta) {
    if (delta < 0) {
      if (this.history.length === 0) return;
      if (this.historyIdx === -1) { this.draftLine = this.line; this.historyIdx = this.history.length - 1; }
      else if (this.historyIdx > 0) this.historyIdx--;
      this.line = this.history[this.historyIdx];
    } else {
      if (this.historyIdx === -1) return;
      if (this.historyIdx < this.history.length - 1) this.line = this.history[++this.historyIdx];
      else { this.historyIdx = -1; this.line = this.draftLine; }
    }
    this.cursor = this.line.length;
    this.redrawLine();
  }

  reportRes(res, onOk) {
    if (res.stdout) this.writeLines(res.stdout);
    if (res.stderr) this.writeLines(res.stderr, fmt_red_line);
    if (!res.ok) {
      if (res.diagnostics.length > 0) this.writeDiagnostics(res.diagnostics);
      else this.term.writeln(fmt_cause(res.errorKind || "error", res.error));
    } else onOk(res);
  }

  submitLine(raw) {
    if (!this.runtime) return;
    if (!this.pending && is_meta_command(raw)) {
      this.pushHistory(raw);
      this.handleMeta(raw.trim());
      this.prompt();
      return;
    }
    const combined = this.pending ? `${this.pending}\n${raw}` : raw;
    if (!combined.trim()) { this.pending = ""; this.prompt(); return; }
    if (needs_more_input(combined)) { this.pending = combined; this.prompt(); return; }

    this.pending = "";
    this.pushHistory(combined);
    this.busy = true;
    try {
      this.reportRes(this.runtime.evalRepl(this.defs, this.stmts, combined), (res) => {
        this.defs = res.nextDefs;
        this.stmts = res.nextStmts;
        this.notifySession();
        const line = fmt_eval_status(res.kind, res.value || "", res.elapsedMs.toFixed(1));
        if (line) this.term.writeln(line);
      });
    } catch (err) {
      this.term.writeln(fmt_wasm_error(String(err)));
    } finally {
      this.busy = false;
      this.prompt();
    }
  }

  handleMeta(cmdLine) {
    const cmd = meta_command_name(cmdLine);
    const arg = meta_command_arg(cmdLine);
    switch (cmd) {
      case ":help": case ":h": this.term.writeln(repl_help_text()); break;
      case ":clear": this.term.write("\x1b[2J\x1b[H"); break;
      case ":reset": this.defs = ""; this.stmts = ""; this.notifySession(); this.term.writeln(fmt_session_reset()); break;
      case ":defs":
        if (!this.defs && !this.stmts) this.term.writeln(fmt_empty_session());
        else {
          if (this.defs) { this.term.writeln(fmt_section_header("definitions")); this.writeLines(this.defs); }
          if (this.stmts) { this.term.writeln(fmt_section_header("bindings")); this.writeLines(this.stmts); }
        }
        break;
      case ":load": {
        const extracted = extract_top_level_defs(this.hooks.getEditorCode());
        if (!extracted) { this.term.writeln(fmt_no_defs()); break; }
        const diags = this.runtime.check(extracted);
        if (diags.length > 0) { this.writeDiagnostics(diags); break; }
        this.defs = extracted; this.notifySession();
        this.term.writeln(fmt_loaded());
        break;
      }
      case ":run":
        this.reportRes(this.runtime.run(this.hooks.getEditorCode()), (res) => {
          this.term.writeln(fmt_run_ok(res.elapsedMs.toFixed(1)));
        });
        break;
      case ":check": {
        const diags = this.runtime.check(this.hooks.getEditorCode());
        if (diags.length === 0) this.term.writeln(fmt_check_ok());
        else this.writeDiagnostics(diags);
        break;
      }
      case ":js": {
        const src = arg ? wrap_js_snippet(this.defs, this.stmts, arg) : this.hooks.getEditorCode();
        const res = this.runtime.buildJs(src);
        if (!res.ok) this.writeDiagnostics(res.diagnostics);
        else this.writeLines(tail_lines(res.code, 40), fmt_muted_line);
        break;
      }
      case ":version": this.term.writeln(repl_version_line()); break;
      default: this.term.writeln(fmt_unknown_cmd(cmd));
    }
  }
}
