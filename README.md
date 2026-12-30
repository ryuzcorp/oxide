<div align="center">

# Oxide

**An explicit, unambiguous scripting language built for humans and AI.**

[Website](https://oxide.build) · [Get started](#get-started) · [Language Book](DOCS.md) · [LLM docs](llms.txt) · [Examples](#examples)

</div>

> [!WARNING]
> **Oxide is early v0.1 and will change a lot, with no backward compatibility before 1.0.**
> Built on the [Blood](https://github.com/anomalyco/blood) compiler toolchain (`0.0.25`).

Oxide is a scripting language for servers, CLIs, and the browser. It runs on its own bytecode VM and transpiles to pure ES module JavaScript.

- **Zero hidden control flow.** No `if`/`else` statements and no `for`/`while` loops. Every branch is an exhaustive `case` expression, and iteration uses tail-recursive functions and `|>` pipelines.
- **Explicit effects and failures.** Functions declare every capability they use (`Console`, `Fs`, `Env`, `Location`, `Dom`, `Storage`, `Fetch`, `Web`) and every typed error in `needs` and `fails`.
- **Easy to test.** `provide` swaps in deterministic mocks (`FakeEnv`, `BufferConsole`, `MemFs`, `FakeLocation`, `FakeStorage`, `FakeFetch`) for any lexical block.
- **One concept of absence.** No `null` and no `undefined`. Absence is always `Option(a)` (`.Some(a)` / `.None`), and nullable TypeScript `.d.ts` types (`T | null | undefined`) map to `Option(T)` automatically.
- **Local reasoning.** Immutable values, no implicit numeric coercions, no circular imports, and `where` refined types checked on literals and at runtime via `.check`.
- **Diagnostics as an API.** `oxide check --json` outputs structured errors with exact source spans and concrete fix hints.
- **Renderer-less UI framework (Elm + `Renderer` effect).** Inspired by [Ilha](https://github.com/ilhajs/ilha), JSX produces a generic `View` tree (any lowercase tag, `key`, `Fragment`, `ui.raw`). `ui.mount` runs a single-slot Elm loop (`init`/`update`/`view`) over an explicit `Renderer` effect — swap in `WebRenderer`, `SsrRenderer`, `TestRenderer`, `JsonRenderer`, or your own Canvas / native desktop / mobile UI renderer with `provide`.
- **Works with npm and `.d.ts`.** Import typed npm packages, untyped `.js`/`.mjs` files, or CDN ES modules. Oxide parses real TypeScript declarations (including `lib.dom.d.ts` and `@types/web`) directly.
- **Reliability primitives from Effect.** Built-in `Redacted(a)`, `Duration`, `Schedule` + `retry` (`FakeClock.step`), `resource.use` / `resource.ensuring` cleanup scopes, typed `config` over `Env`, `schema` JSON decoders, and `cause[fail]` vs `cause[defect]` reporting.

## Get started

Build Oxide with [Blood](https://github.com/anomalyco/blood) (`0.0.25`):

```sh
git clone https://github.com/ryuzcorp/oxide.git && cd oxide
blood build oxide.main -o bin/oxide --opt 2

./bin/oxide run examples/hello.oxi
./bin/oxide test examples
./bin/oxide build examples/frontend.oxi --target js -o dist/frontend.js
./bin/oxide build examples/native_blood.oxi --target native -o dist/native_blood
./bin/oxide build examples/native_blood.oxi --target blood -o dist/native_blood.blood
```

To run the compiler's own Blood test suite:

```sh
blood check
blood test
```

| Requirement | Needed for |
| --- | --- |
| Blood `0.0.25` | Building `bin/oxide` and running `blood test` |
| Node.js (optional) | Running transpiled ES module `.js` files outside a browser |
| `node_modules/@types/web` or `typescript` (optional) | Auto-discovered ambient Web `.d.ts` types |

## Examples

### Replace a capability in a test

`provide` swaps in `FakeEnv` and `BufferConsole` for this test, with no real environment or stdout touched.

```gleam
pub fn resolve_port() -> Port
  needs { Env }
  fails { ParseError }
{
  case Env.get("PORT") {
    .None -> 8080
    .Some(raw) -> parse_port(raw)?
  }
}

test "resolve_port parses valid PORT env var" {
  let port = provide { Env: FakeEnv.single("PORT", "3000") } {
    resolve_port()?
  }
  assert port == 3000
}
```

### Refined types and typed failures

`where` checks literal values at compile time; `.check` validates untrusted input at runtime. `try` captures a fallible call into `.Ok` / `.Err`.

```gleam
pub type Port = Int where self >= 1 && self <= 65535

pub fn parse_port(raw: String) -> Port
  fails { ParseError }
{
  case int.parse(raw) {
    .None -> fail .ParseError("not an integer: ${raw}")
    .Some(n) -> case Port.check(n) {
      .None -> fail .ParseError("port out of range: ${n}")
      .Some(port) -> port
    }
  }
}

test "resolve_port fails on out-of-range PORT" {
  let res = provide { Env: FakeEnv.single("PORT", "70000") } {
    try resolve_port()
  }
  let assert .Err(.ParseError(_)) = res
}
```

### Exhaustive `case` and 100k tail recursion

Both the Blood VM (`OP_TAIL_CALL`) and the ES module JS transpiler (`__tco: while (true)`) run tail-recursive functions in constant stack space.

```gleam
pub fn classify(status: Int) -> String {
  case status {
    200 -> "ok"
    code if code >= 400 && code < 500 -> "client error: ${code}"
    code if code >= 500 -> "server error: ${code}"
    _ -> "other"
  }
}

pub fn make_countdown(n: Int, acc: List(Int)) -> List(Int) {
  case n {
    0 -> acc
    k -> make_countdown(k - 1, [k, ..acc])
  }
}

pub fn sum_tail(xs: List(Int), acc: Int) -> Int {
  case xs {
    [] -> acc
    [first, ..rest] -> sum_tail(rest, acc + first)
  }
}

// 5000050000 on both VM and Node.js
let total = make_countdown(100_000, []) |> sum_tail(0)
```

### Renderer-less Elm UI (Web, Canvas, Native, SSR, Tests)

Oxide borrows Ilha's `PaintOps` host seam as `effect Renderer` and `@ilha/model`'s Elm-style architecture as `ui.mount` / `ui.simulate`. The exact same component runs on the browser DOM, a custom Canvas/native bridge, SSR, or DOM-free tests:

```gleam
pub type Msg {
  Increment
  Decrement
  Reset
}

pub fn update(count: Int, msg: Msg) -> Int {
  case msg {
    .Increment -> count + 1
    .Decrement -> count - 1
    .Reset -> 0
  }
}

pub fn view(count: Int, send: fn(Msg) -> Nil) -> View {
  <row gap={8} padding={12}>
    <button key="dec" on_click={fn() -> Nil { send(.Decrement) }}>{"-"}</button>
    <text key="val">{"Count: ${count}"}</text>
    <button key="inc" on_click={fn() -> Nil { send(.Increment) }}>{"+"}</button>
  </row>
}

// Mount with any renderer via `provide`:
provide { Renderer: WebRenderer } {
  ui.mount("#app", 0, update, view)
}

// Or test with zero DOM:
test "Elm counter folds messages without any DOM" {
  assert ui.simulate_model(0, update, [.Increment, .Increment, .Reset, .Increment]) == 1
  let v = ui.simulate(0, update, view, [.Increment, .Increment])
  assert string.contains(ui.render_to_string(v), "Count: 2")
}
```

### JSX components and Web APIs

Lowercase tags call typed Oxide functions with props matched by name; omitted `Option` props default to `.None`. Intrinsic HTML tags render identically on the server (`html.render_to_string`) and in the browser (`Dom.mount`).

```gleam
pub fn badge(label: String, count: Int, tone: Option(String)) -> VNode {
  let cls = case tone {
    .Some(t) -> "badge badge-${t}"
    .None -> "badge"
  }
  <span class={cls}>{"${label}: ${count}"}</span>
}

pub fn app_view() -> VNode
  needs { Location, Storage }
{
  let path = location.pathname()
  let theme = option.unwrap_or(local_storage.get("theme"), "light")
  <section class="card">
    <h2>{"Oxide (${theme}) — ${path}"}</h2>
    <badge count={42} label="Components" />
    <badge label="Warnings" count={0} tone={.Some("ok")} />
  </section>
}
```

### Call npm packages with real `.d.ts` types

Oxide resolves `node_modules` packages (via `package.json` `"types"`/`"typings"` or `@types/<pkg>`), local `.js`/`.mjs` files, and CDN ES module URLs. `snake_case` maps to JS `camelCase` automatically, and nullable returns become `Option(T)`.

```gleam
import "greeter" as greeter
import "tiny-js" as tiny
import "./helper.js" as helper

pub fn main() -> Nil needs { Console } {
  let g = greeter.format_greeting("oxide", True)
  let d = greeter("world")
  let tag = option.unwrap_or(greeter.find_tag("ok"), "none")
  let c = greeter.Counter.new(10)
  let n = c.inc(5)
  Console.print("${greeter.version}|${g}|${d}|${tag}|${n}|${tiny.shout("js")}|${helper.add_one(41)}")
}
```

Transpile and run:

```sh
./bin/oxide build app.oxi --target js -o app.js
node app.js
# 1.2.3|HELLO OXIDE|yo world|TAG-OK|15|js!|42
```

### Machine-readable diagnostics

```sh
./bin/oxide check --json app.oxi
```

```json
[
  {
    "code": "E0402",
    "severity": "error",
    "message": "Function 'save_cfg' uses effect 'Fs' not declared in its 'needs' clause",
    "file": "app.oxi",
    "line": 12,
    "col": 3,
    "span": [210, 234],
    "hint": "Add 'needs { Fs }' to the signature of 'save_cfg' or wrap the call in 'provide { Fs: ... }'"
  }
]
```

### Three targets, one language

| Target | Command | Good for |
| --- | --- | --- |
| Blood Bytecode VM | `oxide run <file.oxi>` | Instant scripting, CLIs, deterministic `oxide test`, SSR checks |
| ES Module JavaScript | `oxide build <path> --target js` | Browsers (`<script type="module">`), Node.js, npm/`.d.ts` interop |
| Native Blood / Binary | `oxide build <path> --target blood\|native` | Standalone native executables, 100k `loop` TCO, direct `import "blood:..."` calls |

### Tools

The `oxide` CLI handles everything in one binary:

| Command | What it does |
| --- | --- |
| `oxide run <file.oxi> [args...]` | Compile to bytecode and execute `main()` |
| `oxide build <path> [-o <out>] [--target js\|blood\|native] [--lib] [--stdout]` | Transpile/build `.oxi` to ES module `.js` (default), `.blood`, or a native binary (alias: `oxide js`) |
| `oxide check [--json] <path>` | Type, effect, exhaustiveness, refinement, and `.d.ts` checks |
| `oxide fmt [--check] <path>` | Format `.oxi` files into the single canonical 2-space style |
| `oxide test <path>` | Run top-level `test "..." { ... }` blocks |

See the full **[Oxide Language Book (`DOCS.md`)](DOCS.md)** for the standard library, all effects and mocks, error codes (`E0100`–`E0501`), and the formal EBNF grammar.

## Repository

| Path | Contents |
| --- | --- |
| [`DOCS.md`](DOCS.md), [`llms.txt`](llms.txt) | Complete language book and compact coding-agent reference |
| [`examples/`](examples/) | Runnable `.oxi` programs (`hello.oxi`, `ports.oxi`, `frontend.oxi`, `modules/`) |
| [`src/lexer.blood`](src/lexer.blood), [`src/parser.blood`](src/parser.blood), [`src/ast.blood`](src/ast.blood) | Lexer, parser, JSX, string imports, and spanned AST |
| [`src/dts.blood`](src/dts.blood), [`src/dts_check.blood`](src/dts_check.blood) | TypeScript `.d.ts` parser, `node_modules` / `lib.dom.d.ts` resolver, and subtyping |
| [`src/loader.blood`](src/loader.blood), [`src/types.blood`](src/types.blood), [`src/check.blood`](src/check.blood) | Module loader, HM inference, `needs`/`fails`, exhaustiveness, refinements |
| [`src/codegen.blood`](src/codegen.blood), [`src/vm.blood`](src/vm.blood), [`src/web_vm.blood`](src/web_vm.blood) | Bytecode compiler (`OP_TAIL_CALL`), VM, Web SSR, and `Fake*` mocks |
| [`src/bloodgen.blood`](src/bloodgen.blood), [`src/jsgen.blood`](src/jsgen.blood) | Native Blood (`--target blood`/`native`) and ES module JS transpilers |
| [`src/fmt.blood`](src/fmt.blood), [`src/diag.blood`](src/diag.blood), [`src/main.blood`](src/main.blood) | Canonical formatter, JSON/human diagnostics, and CLI |
| [`src/oxide_tests.blood`](src/oxide_tests.blood) | Blood unit and integration test suite |

## Issues

Bug reports and ideas are welcome in [issues](https://github.com/ryuzcorp/oxide/issues).
