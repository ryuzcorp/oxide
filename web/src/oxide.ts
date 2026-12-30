export interface Diagnostic {
  code: string;
  severity: "error" | "warning" | string;
  message: string;
  file: string;
  line: number;
  col: number;
  span: [number, number];
  hint: string;
}

export interface CodeResult {
  ok: boolean;
  code: string;
  diagnostics: Diagnostic[];
}

export interface RunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  errorKind: "" | "fail" | "defect" | "check" | string;
  error: string;
  diagnostics: Diagnostic[];
  elapsedMs: number;
}

export interface TestCaseResult {
  name: string;
  line: number;
  ok: boolean;
  error: string;
}

export interface TestResult {
  ok: boolean;
  passed: number;
  failed: number;
  results: TestCaseResult[];
  diagnostics: Diagnostic[];
  elapsedMs: number;
}

export interface ReplResult {
  ok: boolean;
  kind: "empty" | "def" | "let" | "expr" | "error";
  value: string;
  stdout: string;
  stderr: string;
  errorKind: "" | "fail" | "defect" | "check" | "internal" | string;
  error: string;
  diagnostics: Diagnostic[];
  nextDefs: string;
  nextStmts: string;
  elapsedMs: number;
}

interface OxideWasmExports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors?: () => void;
  blood_alloc: (size: number, align: number) => number;
  blood_free: (ptr: number, size: number) => void;
  oxide_check: (inPtr: number, inLen: number, outPtr: number, outLen: number) => number;
  oxide_fmt: (inPtr: number, inLen: number, outPtr: number, outLen: number) => number;
  oxide_build_js: (inPtr: number, inLen: number, outPtr: number, outLen: number) => number;
  oxide_run: (inPtr: number, inLen: number, outPtr: number, outLen: number) => number;
  oxide_test: (inPtr: number, inLen: number, outPtr: number, outLen: number) => number;
  oxide_eval_repl: (inPtr: number, inLen: number, outPtr: number, outLen: number) => number;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export class OxideRuntime {
  private readonly exports: OxideWasmExports;
  readonly wasmBytes: number;

  private constructor(exports: OxideWasmExports, wasmBytes: number) {
    this.exports = exports;
    this.wasmBytes = wasmBytes;
  }

  static async load(url = "./oxide.wasm"): Promise<OxideRuntime> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
    }
    const buf = await res.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(buf);
    const exports = instance.exports as unknown as OxideWasmExports;
    if (exports.__wasm_call_ctors) {
      exports.__wasm_call_ctors();
    }
    return new OxideRuntime(exports, buf.byteLength);
  }

  private call(
    fnName:
      | "oxide_check"
      | "oxide_fmt"
      | "oxide_build_js"
      | "oxide_run"
      | "oxide_test"
      | "oxide_eval_repl",
    input: string,
  ): string {
    const e = this.exports;
    const inBytes = enc.encode(input);
    const inAlloc = Math.max(1, inBytes.length);
    const inPtr = e.blood_alloc(inAlloc, 1) >>> 0;
    if (inPtr === 0) {
      throw new Error("WASM out of memory allocating input buffer");
    }
    try {
      new Uint8Array(e.memory.buffer, inPtr, inBytes.length).set(inBytes);
      let cap = 65536;
      for (let attempt = 0; attempt < 5; attempt++) {
        const allocCap = cap;
        const outPtr = e.blood_alloc(allocCap, 1) >>> 0;
        if (outPtr === 0) {
          throw new Error("WASM out of memory allocating output buffer");
        }
        try {
          const needed = e[fnName](inPtr, inBytes.length, outPtr, allocCap) >>> 0;
          if (needed <= allocCap) {
            return dec.decode(new Uint8Array(e.memory.buffer, outPtr, needed));
          }
          cap = needed + 256;
        } finally {
          e.blood_free(outPtr, allocCap);
        }
      }
      throw new Error("Output buffer retry limit exceeded");
    } finally {
      e.blood_free(inPtr, inAlloc);
    }
  }

  check(source: string): Diagnostic[] {
    return JSON.parse(this.call("oxide_check", source)) as Diagnostic[];
  }

  format(source: string): CodeResult {
    return JSON.parse(this.call("oxide_fmt", source)) as CodeResult;
  }

  buildJs(source: string): CodeResult {
    return JSON.parse(this.call("oxide_build_js", source)) as CodeResult;
  }

  run(source: string): RunResult {
    const t0 = performance.now();
    const res = JSON.parse(this.call("oxide_run", source)) as Omit<RunResult, "elapsedMs">;
    return { ...res, elapsedMs: performance.now() - t0 };
  }

  test(source: string): TestResult {
    const t0 = performance.now();
    const res = JSON.parse(this.call("oxide_test", source)) as Omit<TestResult, "elapsedMs">;
    return { ...res, elapsedMs: performance.now() - t0 };
  }

  evalRepl(defs: string, stmts: string, input: string): ReplResult {
    const t0 = performance.now();
    const payload = JSON.stringify({ defs, stmts, input });
    const res = JSON.parse(this.call("oxide_eval_repl", payload)) as Omit<
      ReplResult,
      "elapsedMs"
    >;
    return { ...res, elapsedMs: performance.now() - t0 };
  }
}
