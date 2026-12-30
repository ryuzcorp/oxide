import { FitAddon, init, Terminal } from "ghostty-web";
import type { Diagnostic, OxideRuntime } from "./oxide";

const HISTORY_KEY = "oxide.repl.history.v1";
const MAX_HISTORY = 200;

const C = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  rust: "\x1b[38;2;249;115;22m",
  amber: "\x1b[38;2;251;191;36m",
  green: "\x1b[38;2;52;211;153m",
  red: "\x1b[38;2;248;113;113m",
  blue: "\x1b[38;2;96;165;250m",
  cyan: "\x1b[38;2;103;232;249m",
  muted: "\x1b[38;2;139;147;166m",
};

const PROMPT_MAIN = `${C.bold}${C.rust}oxi>${C.reset} `;
const PROMPT_CONT = `${C.dim}${C.rust}...>${C.reset} `;
const PROMPT_VISIBLE_LEN = 5;

export type TermThemeMode = "light" | "dark";

const TERM_THEMES: Record<
  TermThemeMode,
  NonNullable<NonNullable<ConstructorParameters<typeof Terminal>[0]>["theme"]>
> = {
  dark: {
    background: "#0d1017",
    foreground: "#e6e9ef",
    cursor: "#f97316",
    cursorAccent: "#0d1017",
    selectionBackground: "#2c3548",
    black: "#181b22",
    red: "#f87171",
    green: "#34d399",
    yellow: "#fbbf24",
    blue: "#60a5fa",
    magenta: "#c084fc",
    cyan: "#67e8f9",
    white: "#e6e9ef",
    brightBlack: "#5c657a",
    brightRed: "#fca5a5",
    brightGreen: "#6ee7b7",
    brightYellow: "#fde68a",
    brightBlue: "#93c5fd",
    brightMagenta: "#d8b4fe",
    brightCyan: "#a5f3fc",
    brightWhite: "#f8fafc",
  },
  light: {
    background: "#fafafa",
    foreground: "#18181b",
    cursor: "#ea580c",
    cursorAccent: "#fafafa",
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

export interface ReplHooks {
  getEditorCode: () => string;
  onSessionChange?: (defsCount: number, stmtsCount: number) => void;
  initialTheme?: TermThemeMode;
}

function countNonEmptyLines(s: string): number {
  if (!s.trim()) return 0;
  return s.split("\n").filter((l) => l.trim().length > 0).length;
}

function needsMoreInput(buf: string): boolean {
  let braces = 0;
  let parens = 0;
  let brackets = 0;
  let inStr = false;
  for (let i = 0; i < buf.length; i++) {
    const ch = buf[i];
    if (inStr) {
      if (ch === "\\" && i + 1 < buf.length) {
        i++;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === "/" && buf[i + 1] === "/") {
      while (i < buf.length && buf[i] !== "\n") i++;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      continue;
    }
    if (ch === "{") braces++;
    else if (ch === "}") braces--;
    else if (ch === "(") parens++;
    else if (ch === ")") parens--;
    else if (ch === "[") brackets++;
    else if (ch === "]") brackets--;
  }
  if (braces > 0 || parens > 0 || brackets > 0 || inStr) return true;
  const trimmed = buf.trimEnd();
  return trimmed.endsWith("|>") || trimmed.endsWith("->") || trimmed.endsWith("=");
}

function extractTopLevelDefs(src: string): string {
  const lines = src.split("\n");
  const out: string[] = [];
  let skippingMain = false;
  let mainDepth = 0;
  for (const line of lines) {
    const t = line.trim();
    if (!skippingMain && /^pub\s+fn\s+main\s*\(/.test(t)) {
      skippingMain = true;
      mainDepth = 0;
      for (const ch of line) {
        if (ch === "{") mainDepth++;
        else if (ch === "}") mainDepth--;
      }
      if (mainDepth <= 0 && line.includes("}")) {
        skippingMain = false;
      }
      continue;
    }
    if (skippingMain) {
      for (const ch of line) {
        if (ch === "{") mainDepth++;
        else if (ch === "}") mainDepth--;
      }
      if (mainDepth <= 0) {
        skippingMain = false;
      }
      continue;
    }
    out.push(line);
  }
  return out.join("\n").trim();
}

export class OxideRepl {
  private term: Terminal;
  private fitAddon: FitAddon;
  private runtime: OxideRuntime | null = null;
  private hooks: ReplHooks;

  private defs = "";
  private stmts = "";
  private line = "";
  private cursor = 0;
  private pending = "";
  private history: string[] = [];
  private historyIdx = -1;
  private draftLine = "";
  private busy = false;

  private constructor(term: Terminal, fitAddon: FitAddon, hooks: ReplHooks) {
    this.term = term;
    this.fitAddon = fitAddon;
    this.hooks = hooks;
    this.history = this.loadHistory();
  }

  static async create(container: HTMLElement, hooks: ReplHooks): Promise<OxideRepl> {
    await init();
    const initialMode: TermThemeMode = hooks.initialTheme ?? "dark";
    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: "bar",
      fontSize: 13,
      fontFamily:
        '"JetBrains Mono", "Fira Code", "Berkeley Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
      theme: TERM_THEMES[initialMode],
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(container);
    fitAddon.fit();
    fitAddon.observeResize();

    const repl = new OxideRepl(term, fitAddon, hooks);
    repl.printBanner();
    term.onData((data) => repl.handleData(data));
    return repl;
  }

  setRuntime(runtime: OxideRuntime): void {
    this.runtime = runtime;
    this.term.writeln(
      `${C.green}ready${C.reset} ${C.muted}oxide.wasm (${(runtime.wasmBytes / 1024 / 1024).toFixed(2)} MB) — type ${C.reset}:help${C.muted} for commands${C.reset}`,
    );
    this.prompt();
  }

  setLoadError(err: string): void {
    this.term.writeln(`${C.red}error:${C.reset} failed to load oxide.wasm: ${err}`);
  }

  setTheme(mode: TermThemeMode): void {
    this.term.options.theme = TERM_THEMES[mode];
  }

  fit(): void {
    this.fitAddon.fit();
  }

  focus(): void {
    this.term.focus();
  }

  runCommand(cmd: string): void {
    if (!this.runtime) return;
    this.term.write(`\r\x1b[2K${PROMPT_MAIN}${cmd}\r\n`);
    this.line = "";
    this.cursor = 0;
    this.pending = "";
    this.submitLine(cmd);
  }

  private printBanner(): void {
    this.term.writeln(
      `${C.bold}${C.rust}oxide${C.reset} ${C.dim}v0.1.0${C.reset} ${C.muted}interactive REPL (ghostty-web + WebAssembly)${C.reset}`,
    );
    this.term.writeln(`${C.muted}initializing oxide.wasm...${C.reset}`);
  }

  private notifySession(): void {
    const defCount = (this.defs.match(/^(?:pub\s+)?(?:fn|type|effect|import|test)\b/gm) ?? [])
      .length;
    const stmtCount = countNonEmptyLines(this.stmts);
    this.hooks.onSessionChange?.(defCount, stmtCount);
  }

  private currentPrompt(): string {
    return this.pending ? PROMPT_CONT : PROMPT_MAIN;
  }

  private prompt(): void {
    this.term.write(this.currentPrompt());
  }

  private redrawLine(): void {
    const p = this.currentPrompt();
    const targetCol = PROMPT_VISIBLE_LEN + this.cursor + 1;
    this.term.write(`\r\x1b[2K${p}${this.line}\x1b[${targetCol}G`);
  }

  private writeMultiline(text: string, prefix = "", color = ""): void {
    if (!text) return;
    const normalized = text.replace(/\r?\n$/, "");
    for (const ln of normalized.split(/\r?\n/)) {
      this.term.writeln(`${prefix}${color}${ln}${color ? C.reset : ""}`);
    }
  }

  private writeDiagnostics(diags: Diagnostic[]): void {
    for (const d of diags) {
      this.term.writeln(
        `${C.red}error[${d.code}]${C.reset} ${C.bold}${d.message}${C.reset} ${C.muted}(${d.file}:${d.line}:${d.col})${C.reset}`,
      );
      if (d.hint) {
        this.term.writeln(`  ${C.cyan}hint:${C.reset} ${d.hint}`);
      }
    }
  }

  private loadHistory(): string[] {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  }

  private pushHistory(entry: string): void {
    const trimmed = entry.trim();
    if (!trimmed) return;
    if (this.history[this.history.length - 1] !== trimmed) {
      this.history.push(trimmed);
      if (this.history.length > MAX_HISTORY) {
        this.history = this.history.slice(this.history.length - MAX_HISTORY);
      }
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(this.history));
      } catch {
        // ignore storage quota errors
      }
    }
    this.historyIdx = -1;
    this.draftLine = "";
  }

  private handleData(data: string): void {
    if (!this.runtime || this.busy) return;

    let i = 0;
    while (i < data.length) {
      // Escape sequences (arrow keys, Home/End, Delete)
      if (data[i] === "\x1b") {
        if (data.startsWith("\x1b[A", i)) {
          this.historyPrev();
          i += 3;
          continue;
        }
        if (data.startsWith("\x1b[B", i)) {
          this.historyNext();
          i += 3;
          continue;
        }
        if (data.startsWith("\x1b[C", i)) {
          if (this.cursor < this.line.length) {
            this.cursor++;
            this.term.write("\x1b[C");
          }
          i += 3;
          continue;
        }
        if (data.startsWith("\x1b[D", i)) {
          if (this.cursor > 0) {
            this.cursor--;
            this.term.write("\x1b[D");
          }
          i += 3;
          continue;
        }
        if (data.startsWith("\x1b[H", i) || data.startsWith("\x1bOH", i)) {
          this.cursor = 0;
          this.redrawLine();
          i += 3;
          continue;
        }
        if (data.startsWith("\x1b[F", i) || data.startsWith("\x1bOF", i)) {
          this.cursor = this.line.length;
          this.redrawLine();
          i += 3;
          continue;
        }
        if (data.startsWith("\x1b[3~", i)) {
          if (this.cursor < this.line.length) {
            this.line = this.line.slice(0, this.cursor) + this.line.slice(this.cursor + 1);
            this.redrawLine();
          }
          i += 4;
          continue;
        }
        // Skip unknown CSI/ESC sequence
        i++;
        if (i < data.length && data[i] === "[") {
          i++;
          while (i < data.length && data[i] >= "0" && data[i] <= "?") i++;
          while (i < data.length && data[i] >= " " && data[i] <= "/") i++;
          if (i < data.length) i++;
        }
        continue;
      }

      const ch = data[i];
      i++;

      if (ch === "\r" || ch === "\n") {
        // Consume CRLF as one newline
        if (ch === "\r" && data[i] === "\n") i++;
        const entered = this.line;
        this.term.write("\r\n");
        this.line = "";
        this.cursor = 0;
        this.submitLine(entered);
        continue;
      }

      // Backspace / DEL
      if (ch === "\x7f" || ch === "\b") {
        if (this.cursor > 0) {
          this.line = this.line.slice(0, this.cursor - 1) + this.line.slice(this.cursor);
          this.cursor--;
          this.redrawLine();
        }
        continue;
      }

      // Ctrl+C
      if (ch === "\x03") {
        this.term.write("^C\r\n");
        this.line = "";
        this.cursor = 0;
        this.pending = "";
        this.historyIdx = -1;
        this.prompt();
        continue;
      }

      // Ctrl+L (clear screen)
      if (ch === "\x0c") {
        this.term.write("\x1b[2J\x1b[H");
        this.redrawLine();
        continue;
      }

      // Ctrl+A (beginning of line)
      if (ch === "\x01") {
        this.cursor = 0;
        this.redrawLine();
        continue;
      }

      // Ctrl+E (end of line)
      if (ch === "\x05") {
        this.cursor = this.line.length;
        this.redrawLine();
        continue;
      }

      // Ctrl+U (kill to beginning)
      if (ch === "\x15") {
        this.line = this.line.slice(this.cursor);
        this.cursor = 0;
        this.redrawLine();
        continue;
      }

      // Ctrl+K (kill to end)
      if (ch === "\x0b") {
        this.line = this.line.slice(0, this.cursor);
        this.redrawLine();
        continue;
      }

      // Ctrl+W (delete previous word)
      if (ch === "\x17") {
        let p = this.cursor;
        while (p > 0 && this.line[p - 1] === " ") p--;
        while (p > 0 && this.line[p - 1] !== " ") p--;
        this.line = this.line.slice(0, p) + this.line.slice(this.cursor);
        this.cursor = p;
        this.redrawLine();
        continue;
      }

      // Tab -> 2 spaces
      if (ch === "\t") {
        this.insertText("  ");
        continue;
      }

      // Printable character
      if (ch >= " ") {
        this.insertText(ch);
      }
    }
  }

  private insertText(text: string): void {
    this.line = this.line.slice(0, this.cursor) + text + this.line.slice(this.cursor);
    this.cursor += text.length;
    if (this.cursor === this.line.length) {
      this.term.write(text);
    } else {
      this.redrawLine();
    }
  }

  private historyPrev(): void {
    if (this.history.length === 0) return;
    if (this.historyIdx === -1) {
      this.draftLine = this.line;
      this.historyIdx = this.history.length - 1;
    } else if (this.historyIdx > 0) {
      this.historyIdx--;
    }
    this.line = this.history[this.historyIdx];
    this.cursor = this.line.length;
    this.redrawLine();
  }

  private historyNext(): void {
    if (this.historyIdx === -1) return;
    if (this.historyIdx < this.history.length - 1) {
      this.historyIdx++;
      this.line = this.history[this.historyIdx];
    } else {
      this.historyIdx = -1;
      this.line = this.draftLine;
    }
    this.cursor = this.line.length;
    this.redrawLine();
  }

  private submitLine(raw: string): void {
    if (!this.runtime) return;

    // Meta commands only on fresh prompt
    if (!this.pending && raw.trim().startsWith(":")) {
      this.pushHistory(raw);
      this.handleMeta(raw.trim());
      this.prompt();
      return;
    }

    const combined = this.pending ? `${this.pending}\n${raw}` : raw;
    if (!combined.trim()) {
      this.pending = "";
      this.prompt();
      return;
    }

    if (needsMoreInput(combined)) {
      this.pending = combined;
      this.prompt();
      return;
    }

    this.pending = "";
    this.pushHistory(combined);

    this.busy = true;
    try {
      const res = this.runtime.evalRepl(this.defs, this.stmts, combined);
      if (res.stdout) this.writeMultiline(res.stdout);
      if (res.stderr) this.writeMultiline(res.stderr, "", C.red);

      if (!res.ok) {
        if (res.diagnostics.length > 0) {
          this.writeDiagnostics(res.diagnostics);
        } else if (res.errorKind === "fail") {
          this.term.writeln(`${C.red}cause[fail]:${C.reset} ${res.error}`);
        } else if (res.errorKind === "defect") {
          this.term.writeln(`${C.red}cause[defect]:${C.reset} ${res.error}`);
        } else {
          this.term.writeln(`${C.red}error:${C.reset} ${res.error}`);
        }
      } else {
        this.defs = res.nextDefs;
        this.stmts = res.nextStmts;
        this.notifySession();
        if (res.kind === "def") {
          this.term.writeln(`${C.green}defined${C.reset} ${C.muted}(${res.elapsedMs.toFixed(1)} ms)${C.reset}`);
        } else if (res.kind === "let") {
          const valSuffix = res.value ? ` ${C.amber}${res.value}${C.reset}` : "";
          this.term.writeln(`${C.green}bound${C.reset}${valSuffix} ${C.muted}(${res.elapsedMs.toFixed(1)} ms)${C.reset}`);
        } else if (res.kind === "expr") {
          this.term.writeln(`${C.blue}=>${C.reset} ${C.amber}${res.value}${C.reset} ${C.muted}(${res.elapsedMs.toFixed(1)} ms)${C.reset}`);
        }
      }
    } catch (err) {
      this.term.writeln(`${C.red}wasm error:${C.reset} ${String(err)}`);
    } finally {
      this.busy = false;
      this.prompt();
    }
  }

  private handleMeta(cmdLine: string): void {
    if (!this.runtime) return;
    const sp = cmdLine.indexOf(" ");
    const cmd = sp === -1 ? cmdLine : cmdLine.slice(0, sp);
    const arg = sp === -1 ? "" : cmdLine.slice(sp + 1).trim();

    switch (cmd) {
      case ":help":
      case ":h":
        this.term.writeln(`${C.bold}Oxide REPL commands:${C.reset}`);
        this.term.writeln(`  ${C.rust}:load${C.reset}      Load definitions from editor (excluding main)`);
        this.term.writeln(`  ${C.rust}:run${C.reset}       Run editor main() in this terminal`);
        this.term.writeln(`  ${C.rust}:check${C.reset}     Type & effect check the editor buffer`);
        this.term.writeln(`  ${C.rust}:js${C.reset} <code> Transpile editor or snippet to ES module JS`);
        this.term.writeln(`  ${C.rust}:defs${C.reset}      Show active REPL definitions and let bindings`);
        this.term.writeln(`  ${C.rust}:reset${C.reset}     Clear all REPL definitions and bindings`);
        this.term.writeln(`  ${C.rust}:clear${C.reset}     Clear terminal output`);
        this.term.writeln(`  ${C.rust}:version${C.reset}   Print Oxide version`);
        this.term.writeln(`${C.muted}Shortcuts: Up/Down history · Ctrl+C cancel · Ctrl+L clear · multi-line auto-continues${C.reset}`);
        break;

      case ":clear":
        this.term.write("\x1b[2J\x1b[H");
        break;

      case ":reset":
        this.defs = "";
        this.stmts = "";
        this.notifySession();
        this.term.writeln(`${C.muted}session reset.${C.reset}`);
        break;

      case ":defs":
        if (!this.defs && !this.stmts) {
          this.term.writeln(`${C.muted}(empty session)${C.reset}`);
        } else {
          if (this.defs) {
            this.term.writeln(`${C.blue}// definitions${C.reset}`);
            this.writeMultiline(this.defs);
          }
          if (this.stmts) {
            this.term.writeln(`${C.blue}// bindings${C.reset}`);
            this.writeMultiline(this.stmts);
          }
        }
        break;

      case ":load": {
        const extracted = extractTopLevelDefs(this.hooks.getEditorCode());
        if (!extracted) {
          this.term.writeln(`${C.muted}no top-level definitions found in editor.${C.reset}`);
          break;
        }
        const diags = this.runtime.check(extracted);
        if (diags.length > 0) {
          this.writeDiagnostics(diags);
          break;
        }
        this.defs = extracted;
        this.notifySession();
        this.term.writeln(`${C.green}loaded${C.reset} editor definitions into REPL session.`);
        break;
      }

      case ":run": {
        const res = this.runtime.run(this.hooks.getEditorCode());
        if (res.stdout) this.writeMultiline(res.stdout);
        if (res.stderr) this.writeMultiline(res.stderr, "", C.red);
        if (!res.ok) {
          if (res.diagnostics.length > 0) this.writeDiagnostics(res.diagnostics);
          else this.term.writeln(`${C.red}cause[${res.errorKind || "error"}]:${C.reset} ${res.error}`);
        } else {
          this.term.writeln(`${C.green}ok${C.reset} ${C.muted}(${res.elapsedMs.toFixed(1)} ms)${C.reset}`);
        }
        break;
      }

      case ":check": {
        const diags = this.runtime.check(this.hooks.getEditorCode());
        if (diags.length === 0) {
          this.term.writeln(`${C.green}ok:${C.reset} no errors`);
        } else {
          this.writeDiagnostics(diags);
        }
        break;
      }

      case ":js": {
        const src = arg
          ? `${this.defs}\npub fn main() -> Nil {\n${this.stmts}\n  ${arg}\n  Nil\n}\n`
          : this.hooks.getEditorCode();
        const res = this.runtime.buildJs(src);
        if (!res.ok) {
          this.writeDiagnostics(res.diagnostics);
        } else {
          const lines = res.code.trimEnd().split("\n");
          const preview = lines.slice(Math.max(0, lines.length - 40)).join("\n");
          this.writeMultiline(preview, "", C.muted);
        }
        break;
      }

      case ":version":
        this.term.writeln(`${C.rust}oxide${C.reset} 0.1.0 (wasm32-unknown-unknown)`);
        break;

      default:
        this.term.writeln(`${C.red}unknown command:${C.reset} ${cmd} (try ${C.rust}:help${C.reset})`);
    }
  }
}
