// Thin ghostty-web terminal shell; banner, prompts, help, ANSI diagnostics,
// balance checking, def extraction, and session counters come from `repl_core.oxi`.
import { FitAddon, init, Terminal } from "ghostty-web";
import {
  extract_top_level_defs,
  format_diag_ansi,
  format_session_meta,
  is_meta_command,
  needs_more_input,
  prompt_cont,
  prompt_main,
  repl_banner,
  repl_help_text,
  repl_version_line,
} from "./repl_core.js";

const HISTORY_KEY = "oxide.repl.history.v1";
const MAX_HISTORY = 200;
const PROMPT_VISIBLE_LEN = 5;

const C = {
  reset: "\x1b[0m",
  green: "\x1b[38;2;52;211;153m",
  red: "\x1b[38;2;248;113;113m",
  amber: "\x1b[38;2;251;191;36m",
  blue: "\x1b[38;2;96;165;250m",
  muted: "\x1b[38;2;139;147;166m",
};

const TERM_THEMES = {
  dark: {
    background: "#0e1115",
    foreground: "#e4e7ee",
    cursor: "#f97316",
    cursorAccent: "#0e1115",
    selectionBackground: "#2c3548",
    black: "#181b22",
    red: "#f87171",
    green: "#34d399",
    yellow: "#fbbf24",
    blue: "#60a5fa",
    magenta: "#c084fc",
    cyan: "#67e8f9",
    white: "#e4e7ee",
    brightBlack: "#636c82",
    brightRed: "#fca5a5",
    brightGreen: "#6ee7b7",
    brightYellow: "#fde68a",
    brightBlue: "#93c5fd",
    brightMagenta: "#d8b4fe",
    brightCyan: "#a5f3fc",
    brightWhite: "#f8fafc",
  },
  light: {
    background: "#ffffff",
    foreground: "#18181b",
    cursor: "#ea580c",
    cursorAccent: "#ffffff",
    selectionBackground: "#fed7aa",
    black: "#18181b",
    red: "#dc2626",
    green: "#059669",
    yellow: "#b45309",
    blue: "#2563eb",
    magenta: "#7c3aed",
    cyan: "#0891b2",
    white: "#e4e4e7",
    brightBlack: "#71717a",
    brightRed: "#ef4444",
    brightGreen: "#10b981",
    brightYellow: "#d97706",
    brightBlue: "#3b82f6",
    brightMagenta: "#8b5cf6",
    brightCyan: "#06b6d4",
    brightWhite: "#ffffff",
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
    const initialMode = hooks.initialTheme ?? "dark";
    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: "bar",
      fontSize: 13,
      fontFamily: '"JetBrains Mono", "Fira Code", "Berkeley Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
      theme: TERM_THEMES[initialMode],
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
    this.term.writeln(
      `${C.green}ready${C.reset} ${C.muted}oxide.wasm (${(runtime.wasmBytes / 1024 / 1024).toFixed(2)} MB) — type ${C.reset}:help${C.muted} for commands${C.reset}`,
    );
    this.prompt();
  }

  setLoadError(err) {
    this.term.writeln(`${C.red}error:${C.reset} failed to load oxide.wasm: ${err}`);
  }

  setTheme(mode) {
    this.term.options.theme = TERM_THEMES[mode] ?? TERM_THEMES.dark;
  }

  fit() {
    try { this.fitAddon.fit(); } catch { /* ignore transient zero-size drags */ }
  }

  focus() {
    this.term.focus();
  }

  runCommand(cmd) {
    if (!this.runtime) return;
    this.term.write(`\r\x1b[2K${prompt_main()}${cmd}\r\n`);
    this.line = "";
    this.cursor = 0;
    this.pending = "";
    this.submitLine(cmd);
  }

  notifySession() {
    this.hooks.onSessionChange?.(format_session_meta(this.defs, this.stmts));
  }

  currentPrompt() {
    return this.pending ? prompt_cont() : prompt_main();
  }

  prompt() {
    this.term.write(this.currentPrompt());
  }

  redrawLine() {
    const col = PROMPT_VISIBLE_LEN + this.cursor + 1;
    this.term.write(`\r\x1b[2K${this.currentPrompt()}${this.line}\x1b[${col}G`);
  }

  writeMultiline(text, color = "") {
    if (!text) return;
    const normalized = text.replace(/\r?\n$/, "");
    for (const ln of normalized.split(/\r?\n/)) {
      this.term.writeln(`${color}${ln}${color ? C.reset : ""}`);
    }
  }

  writeDiagnostics(diags) {
    for (const d of diags) {
      this.term.writeln(format_diag_ansi(d.code, d.message, d.file, d.line, d.col, d.hint || ""));
    }
  }

  loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch { return []; }
  }

  pushHistory(entry) {
    const trimmed = entry.trim();
    if (!trimmed) return;
    if (this.history[this.history.length - 1] !== trimmed) {
      this.history.push(trimmed);
      if (this.history.length > MAX_HISTORY) this.history = this.history.slice(this.history.length - MAX_HISTORY);
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(this.history)); } catch { /* ignore */ }
    }
    this.historyIdx = -1;
    this.draftLine = "";
  }

  handleData(data) {
    if (!this.runtime || this.busy) return;
    let i = 0;
    while (i < data.length) {
      if (data[i] === "\x1b") {
        if (data.startsWith("\x1b[A", i)) { this.historyPrev(); i += 3; continue; }
        if (data.startsWith("\x1b[B", i)) { this.historyNext(); i += 3; continue; }
        if (data.startsWith("\x1b[C", i)) { if (this.cursor < this.line.length) { this.cursor++; this.term.write("\x1b[C"); } i += 3; continue; }
        if (data.startsWith("\x1b[D", i)) { if (this.cursor > 0) { this.cursor--; this.term.write("\x1b[D"); } i += 3; continue; }
        if (data.startsWith("\x1b[H", i) || data.startsWith("\x1bOH", i)) { this.cursor = 0; this.redrawLine(); i += 3; continue; }
        if (data.startsWith("\x1b[F", i) || data.startsWith("\x1bOF", i)) { this.cursor = this.line.length; this.redrawLine(); i += 3; continue; }
        if (data.startsWith("\x1b[3~", i)) {
          if (this.cursor < this.line.length) { this.line = this.line.slice(0, this.cursor) + this.line.slice(this.cursor + 1); this.redrawLine(); }
          i += 4;
          continue;
        }
        i++;
        if (i < data.length && data[i] === "[") {
          i++;
          while (i < data.length && data[i] >= "0" && data[i] <= "?") i++;
          while (i < data.length && data[i] >= " " && data[i] <= "/") i++;
          if (i < data.length) i++;
        }
        continue;
      }
      const ch = data[i++];
      if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && data[i] === "\n") i++;
        const entered = this.line;
        this.term.write("\r\n");
        this.line = "";
        this.cursor = 0;
        this.submitLine(entered);
      } else if (ch === "\x7f" || ch === "\b") {
        if (this.cursor > 0) { this.line = this.line.slice(0, this.cursor - 1) + this.line.slice(this.cursor); this.cursor--; this.redrawLine(); }
      } else if (ch === "\x03") {
        this.term.write("^C\r\n"); this.line = ""; this.cursor = 0; this.pending = ""; this.historyIdx = -1; this.prompt();
      } else if (ch === "\x0c") {
        this.term.write("\x1b[2J\x1b[H"); this.redrawLine();
      } else if (ch === "\x01") {
        this.cursor = 0; this.redrawLine();
      } else if (ch === "\x05") {
        this.cursor = this.line.length; this.redrawLine();
      } else if (ch === "\x15") {
        this.line = this.line.slice(this.cursor); this.cursor = 0; this.redrawLine();
      } else if (ch === "\x0b") {
        this.line = this.line.slice(0, this.cursor); this.redrawLine();
      } else if (ch === "\x17") {
        let p = this.cursor;
        while (p > 0 && this.line[p - 1] === " ") p--;
        while (p > 0 && this.line[p - 1] !== " ") p--;
        this.line = this.line.slice(0, p) + this.line.slice(this.cursor);
        this.cursor = p;
        this.redrawLine();
      } else if (ch === "\t") {
        this.insertText("  ");
      } else if (ch >= " ") {
        this.insertText(ch);
      }
    }
  }

  insertText(text) {
    this.line = this.line.slice(0, this.cursor) + text + this.line.slice(this.cursor);
    this.cursor += text.length;
    if (this.cursor === this.line.length) this.term.write(text);
    else this.redrawLine();
  }

  historyPrev() {
    if (this.history.length === 0) return;
    if (this.historyIdx === -1) { this.draftLine = this.line; this.historyIdx = this.history.length - 1; }
    else if (this.historyIdx > 0) this.historyIdx--;
    this.line = this.history[this.historyIdx];
    this.cursor = this.line.length;
    this.redrawLine();
  }

  historyNext() {
    if (this.historyIdx === -1) return;
    if (this.historyIdx < this.history.length - 1) { this.historyIdx++; this.line = this.history[this.historyIdx]; }
    else { this.historyIdx = -1; this.line = this.draftLine; }
    this.cursor = this.line.length;
    this.redrawLine();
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
      const res = this.runtime.evalRepl(this.defs, this.stmts, combined);
      if (res.stdout) this.writeMultiline(res.stdout);
      if (res.stderr) this.writeMultiline(res.stderr, C.red);
      if (!res.ok) {
        if (res.diagnostics.length > 0) this.writeDiagnostics(res.diagnostics);
        else this.term.writeln(`${C.red}cause[${res.errorKind || "error"}]:${C.reset} ${res.error}`);
      } else {
        this.defs = res.nextDefs;
        this.stmts = res.nextStmts;
        this.notifySession();
        if (res.kind === "def") this.term.writeln(`${C.green}defined${C.reset} ${C.muted}(${res.elapsedMs.toFixed(1)} ms)${C.reset}`);
        else if (res.kind === "let") this.term.writeln(`${C.green}bound${C.reset}${res.value ? ` ${C.amber}${res.value}${C.reset}` : ""} ${C.muted}(${res.elapsedMs.toFixed(1)} ms)${C.reset}`);
        else if (res.kind === "expr") this.term.writeln(`${C.blue}=>${C.reset} ${C.amber}${res.value}${C.reset} ${C.muted}(${res.elapsedMs.toFixed(1)} ms)${C.reset}`);
      }
    } catch (err) {
      this.term.writeln(`${C.red}wasm error:${C.reset} ${String(err)}`);
    } finally {
      this.busy = false;
      this.prompt();
    }
  }

  handleMeta(cmdLine) {
    const sp = cmdLine.indexOf(" ");
    const cmd = sp === -1 ? cmdLine : cmdLine.slice(0, sp);
    const arg = sp === -1 ? "" : cmdLine.slice(sp + 1).trim();
    switch (cmd) {
      case ":help": case ":h": this.term.writeln(repl_help_text()); break;
      case ":clear": this.term.write("\x1b[2J\x1b[H"); break;
      case ":reset": this.defs = ""; this.stmts = ""; this.notifySession(); this.term.writeln(`${C.muted}session reset.${C.reset}`); break;
      case ":defs":
        if (!this.defs && !this.stmts) this.term.writeln(`${C.muted}(empty session)${C.reset}`);
        else {
          if (this.defs) { this.term.writeln(`${C.blue}// definitions${C.reset}`); this.writeMultiline(this.defs); }
          if (this.stmts) { this.term.writeln(`${C.blue}// bindings${C.reset}`); this.writeMultiline(this.stmts); }
        }
        break;
      case ":load": {
        const extracted = extract_top_level_defs(this.hooks.getEditorCode());
        if (!extracted) { this.term.writeln(`${C.muted}no top-level definitions found in editor.${C.reset}`); break; }
        const diags = this.runtime.check(extracted);
        if (diags.length > 0) { this.writeDiagnostics(diags); break; }
        this.defs = extracted;
        this.notifySession();
        this.term.writeln(`${C.green}loaded${C.reset} editor definitions into REPL session.`);
        break;
      }
      case ":run": {
        const res = this.runtime.run(this.hooks.getEditorCode());
        if (res.stdout) this.writeMultiline(res.stdout);
        if (res.stderr) this.writeMultiline(res.stderr, C.red);
        if (!res.ok) {
          if (res.diagnostics.length > 0) this.writeDiagnostics(res.diagnostics);
          else this.term.writeln(`${C.red}cause[${res.errorKind || "error"}]:${C.reset} ${res.error}`);
        } else this.term.writeln(`${C.green}ok${C.reset} ${C.muted}(${res.elapsedMs.toFixed(1)} ms)${C.reset}`);
        break;
      }
      case ":check": {
        const diags = this.runtime.check(this.hooks.getEditorCode());
        if (diags.length === 0) this.term.writeln(`${C.green}ok:${C.reset} no errors`);
        else this.writeDiagnostics(diags);
        break;
      }
      case ":js": {
        const src = arg ? `${this.defs}\npub fn main() -> Nil {\n${this.stmts}\n  ${arg}\n  Nil\n}\n` : this.hooks.getEditorCode();
        const res = this.runtime.buildJs(src);
        if (!res.ok) this.writeDiagnostics(res.diagnostics);
        else {
          const lines = res.code.trimEnd().split("\n");
          this.writeMultiline(lines.slice(Math.max(0, lines.length - 40)).join("\n"), C.muted);
        }
        break;
      }
      case ":version": this.term.writeln(repl_version_line()); break;
      default: this.term.writeln(`${C.red}unknown command:${C.reset} ${cmd} (try :help)`);
    }
  }
}
