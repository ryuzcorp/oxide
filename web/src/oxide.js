const enc = new TextEncoder();
const dec = new TextDecoder();

export class OxideRuntime {
  constructor(exports, wasmBytes) {
    this.exports = exports;
    this.wasmBytes = wasmBytes;
  }

  static async load(url = "./oxide.wasm") {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
    }
    const buf = await res.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(buf);
    const exports = instance.exports;
    if (exports.__wasm_call_ctors) {
      exports.__wasm_call_ctors();
    }
    return new OxideRuntime(exports, buf.byteLength);
  }

  call(fnName, input) {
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

  check(source) {
    return JSON.parse(this.call("oxide_check", source));
  }

  format(source) {
    return JSON.parse(this.call("oxide_fmt", source));
  }

  buildJs(source) {
    return JSON.parse(this.call("oxide_build_js", source));
  }

  run(source) {
    const t0 = performance.now();
    const res = JSON.parse(this.call("oxide_run", source));
    return { ...res, elapsedMs: performance.now() - t0 };
  }

  test(source) {
    const t0 = performance.now();
    const res = JSON.parse(this.call("oxide_test", source));
    return { ...res, elapsedMs: performance.now() - t0 };
  }

  evalRepl(defs, stmts, input) {
    const t0 = performance.now();
    const payload = JSON.stringify({ defs, stmts, input });
    const res = JSON.parse(this.call("oxide_eval_repl", payload));
    return { ...res, elapsedMs: performance.now() - t0 };
  }
}
