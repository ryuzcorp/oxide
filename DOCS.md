# The Oxide Language Book

**Version:** `0.1.0` · **Extension:** `.oxi` · **Targets:** Blood Bytecode VM & ES Module JavaScript (Browser / Node.js)

Oxide is an explicit, unambiguous scripting language designed for both human readability and automated/AI code-edit loops. Every branch is exhaustive, every side effect and typed failure is declared in function signatures, absence has a single representation (`Option(a)`), and diagnostics are emitted as structured JSON with concrete fix hints.

---

## Table of Contents

1. [Design Principles](#1-design-principles)
2. [Getting Started](#2-getting-started)
3. [Lexical Structure](#3-lexical-structure)
4. [Types, Values & Absence](#4-types-values--absence)
5. [Custom Sum Types & Refinements](#5-custom-sum-types--refinements)
6. [Bindings, Functions & Pipelines](#6-bindings-functions--pipelines)
7. [Flow Control & Tail Recursion](#7-flow-control--tail-recursion)
8. [Effects, Failures & Capability Mocks](#8-effects-failures--capability-mocks)
9. [Modules & Testing](#9-modules--testing)
10. [Frontend JSX & HTML Rendering](#10-frontend-jsx--html-rendering)
11. [Browser Web APIs](#11-browser-web-apis)
12. [JavaScript Transpilation (ES Modules Only)](#12-javascript-transpilation-es-modules-only)
13. [npm, Local JS & TypeScript `.d.ts` Interop](#13-npm-local-js--typescript-dts-interop)
14. [Standard Library Reference](#14-standard-library-reference)
15. [Effects & Deterministic Mocks Reference](#15-effects--deterministic-mocks-reference)
16. [CLI Reference](#16-cli-reference)
17. [Diagnostics Reference (`--json` & Error Codes)](#17-diagnostics-reference---json--error-codes)
18. [Formal Grammar (EBNF)](#18-formal-grammar-ebnf)
19. [Host Compiler & Runtime Architecture](#19-host-compiler--runtime-architecture)

---

## 1. Design Principles

1. **Zero hidden control flow.** There are no `if`/`else` statements and no `for`/`while` loops. All branching uses exhaustive `case` expressions; all iteration uses recursion (with guaranteed tail-call optimization on both the Blood VM and ES module JavaScript target) and `|>` pipelines.
2. **Zero hidden side effects.** Every capability (`Console`, `Fs`, `Clock`, `Env`, `Http`, `Location`, `Dom`, `Storage`, `History`, `Navigator`, `Window`, `Fetch`, `Web`) and every typed failure is declared explicitly via `needs` and `fails`.
3. **One concept of absence.** There is no `null` and no `undefined`. Absence is represented solely by `Option(a)` (`.Some(a)` / `.None`). `Nil` is strictly the unit type. Nullable TypeScript `.d.ts` values (`T | null | undefined`) automatically map to `Option(T)`.
4. **Local reasoning.** Immutable value semantics everywhere (no `mut` or `move` keywords). No implicit type coercions (`1 + 1.0` is a compile error). No circular imports.
5. **Diagnostics as an API.** Every token and AST node carries source spans `(file, line, col, start, end)`. `oxide check --json` emits structured, machine-readable diagnostics with concrete `hint` strings.
6. **One syntax, three targets.** Run scripts directly on the Blood bytecode VM (`oxide run`), or build to ES module JavaScript (`--target js`), Blood source (`--target blood`), or native executables (`--target native`).

---

## 2. Getting Started

### Building Oxide from Source

Oxide's compiler, checker, formatter, bytecode VM, and JS transpiler are written in **Blood** (`0.0.25`):

```sh
blood check
blood test
blood build oxide.main -o bin/oxide --opt 2
```

### Hello World

Create `hello.oxi`:

```gleam
pub fn main() -> Nil
  needs { Console }
{
  Console.print("Hello, Oxide!")
}
```

Run it on the Blood VM:

```sh
./bin/oxide run hello.oxi
```

Check types, effects, exhaustiveness, and refinements without executing:

```sh
./bin/oxide check hello.oxi
./bin/oxide check --json hello.oxi
```

Transpile it to an ES module and run it with Node.js (or load it in a browser with `<script type="module">`):

```sh
./bin/oxide build hello.oxi --target js -o dist/hello.js
node dist/hello.js
```

### Single-File Scripts

Single-file `.oxi` scripts run directly without a manifest file. Multi-file projects can optionally place an `oxide.toml` at the project root so imports resolve against `<root>/src/` and `<root>/` as well as relative to the importing file.

---

## 3. Lexical Structure

### Encoding, Comments & Delimiters

- **Encoding:** UTF-8 source files (invalid UTF-8 produces `E0100`).
- **Comments:** Line comments start with `//` and run to end of line. There are no block comments in `.oxi`.
- **Semicolons:** None. Line breaks and block structure delimit statements.
- **Formatting:** One canonical style (2-space indentation), enforced by `oxide fmt` with no config flags.

### Identifier Case Rules

Case is enforced by the lexer and parser (`E0101`):

| Category | Convention | Pattern | Examples |
| --- | --- | --- | --- |
| Values, functions, modules, type/effect variables | `snake_case` | `[a-z_][a-z0-9_]*` | `user_name`, `sum_tail`, `math_utils`, `a`, `err` |
| Types, variants, effects | `PascalCase` | `[A-Z][a-zA-Z0-9_]*` | `Int`, `Option`, `Formal`, `Console`, `URL` |

Using uppercase letters in a value/function name (e.g., `helper.addOne`) or PascalCase for a JSX component tag (e.g., `<Card />`) emits `E0101` with a `snake_case` rename hint.

### Reserved Keywords

```
pub import as type effect fn let assert case if needs fails
provide try fail test where True False Nil
```

- `if` exists **solely** as the guard delimiter inside `case` arms (`code if code >= 400 -> ...`).
- `else`, `for`, `while`, `mut`, `move`, and `return` are **not** part of Oxide and emit `E0103` with a concrete rewrite hint.
- `null` and `undefined` are rejected with `E0203` directing you to `Option(a)` (`.Some(v)` / `.None`) or `Nil`.

### Literals

- **`Int`** (signed 64-bit): `42`, `-7`, `1_000_000`.
- **`Float`** (IEEE-754 64-bit): `3.14`, `-0.5`, `1.0`.
- **`Bool`**: `True`, `False`.
- **`Nil`**: `Nil` (the sole unit value).
- **`String`**: double-quoted UTF-8 with `${expr}` interpolation:
  ```gleam
  let greeting = "Hello, ${name}! Total = ${count + 1}"
  ```
  Function and handler values cannot be interpolated into strings (`E0301`).
- **Multiline String**: triple-quoted `"""..."""` with automatic leading-indent stripping across all non-empty content lines.
- **Variant Literal**: dot-prefixed `.Variant` or `.Variant(arg1, arg2)`. Omitting the leading `.` in a pattern emits `E0102`.
- **List Literal**: `[1, 2, 3]`, empty `[]`, and persistent cons/spread `[first, ..rest]`.

---

## 4. Types, Values & Absence

### Built-in Primitive & Core Types

| Type | Description |
| --- | --- |
| `Int` | Signed 64-bit integer (`i64`). |
| `Float` | IEEE-754 64-bit floating-point number (`f64`). |
| `Bool` | Boolean (`True` or `False`). |
| `String` | Immutable UTF-8 string. Raw indexing `s[i]` is forbidden (`E0103`) — use `string.to_graphemes`, `string.slice`, or `string.bytes`. |
| `Nil` | Unit type; sole value is `Nil`. |
| `List(a)` | Immutable persistent linked list (`[]`, `[head, ..tail]`). |
| `Map(k, v)` | Immutable key-value map (`map.new()`, `map.get`, `map.insert`, ...). |
| `Option(a)` | Sole representation of absence (`.Some(a)` \| `.None`). |
| `Result(a, e)` | Result of `try` (`.Ok(a)` \| `.Err(e)`). |

### Built-in Error & Web Types

- **Error sum types:** `IoError(String)`, `ParseError(String)`, `HttpError(String)` (single-variant prelude types).
- **Web/UI types:** `View` (alias for `VNode`), `VNode`, `Html` (alias for `VNode`), `Node` (opaque host node handle owned by a `Renderer`), `Element`, `Event`, `URL`, `URLSearchParams`, `Response`, `JsonValue`.

### Equality, Arithmetic & No Implicit Coercions

- **No implicit coercions:** `1 + 1.0`, `1 == 1.0`, or passing an `Int` where a `Float` is expected are compile errors (`E0301`). Use `int.to_float`, `float.round`, or `float.to_int`.
  *(Exception: when calling a TypeScript `.d.ts` function expecting `number`, both `Int` and `Float` are accepted.)*
- **String concatenation:** `+` works on matching `String` operands (`"a" + "b"`), or use `"${a}${b}"`.
- **Structural equality (`==`, `!=`):** Supported on primitives, `List(a)`, `Map(k, v)`, `Option(a)`, `Result(a, e)`, custom sum types, `URL`, `URLSearchParams`, and `VNode`. **Disallowed** on function and handler values (`E0302`).
- **Ordering (`<`, `<=`, `>`, `>=`):** Requires matching `Int`, `Float`, or `String` operands.
- **Total integer division:** `/` and `%` on `Int` are total and return `0` when the divisor is `0`. For explicit absence on division by zero, use `int.checked_div(a, b) -> Option(Int)` and `int.checked_mod(a, b) -> Option(Int)`.

### Absence (`Option`) vs Failure (`fails`)

```gleam
pub type Option(a) {
  Some(a)
  None
}
```

- **Expected absence** uses `Option(a)`: `Env.get("PORT")`, `map.get(m, k)`, `list.head(xs)`, `int.parse(s)`, `URL.parse(s)`, `local_storage.get("theme")`, and nullable `.d.ts` returns (`string | null`).
- **Operational failure** uses `fails { ErrorType }`: `Fs.read_text(path)` (`fails { IoError }`), `Http.get(url)` (`fails { HttpError }`), `Fetch.get(url)` (`fails { HttpError }`), and `parse_port(raw)` (`fails { ParseError }`).

---

## 5. Custom Sum Types & Refinements

### Custom Sum Types

```gleam
pub type Greeting {
  Formal(String)
  Casual(String)
}

pub type Tree(a) {
  Leaf(a)
  Node(Tree(a), Tree(a))
}
```

Sum types are private to their module unless marked `pub`. Constructors are always written with a leading dot (`.Formal("Ada")`, `.Leaf(1)`) in both expressions and patterns.

### Type Aliases

Non-refined type aliases are transparent:

```gleam
pub type UserId = Int
pub type Html = VNode
```

### Refined Types (`where` + `.check`)

Refinements attach a boolean predicate over `self` to a base type:

```gleam
pub type Port = Int where self >= 1 && self <= 65535
```

- **Compile-time literal checks:** Assigning a literal value to a refined type is evaluated at compile time. `let p: Port = 8080` succeeds; `99999` fails with `E0305`.
- **Unvalidated values rejected:** Passing a plain `Int` variable where a `Port` is expected emits `E0306` with a hint to validate via `Port.check(n)`.
- **Runtime boundary validation:** Every refined type exposes `Type.check(value) -> Option(Type)`:

```gleam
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
```

The checker supports compile-time evaluation over `Int`, `Float`, `Bool`, `String`, `self`, unary `!`/`-`, binary arithmetic/comparison/`&&`/`||`, and `string.len(self)`.

---

## 6. Bindings, Functions & Pipelines

### Flat Destructuring (`let` and `let assert`)

`let` binds patterns directly and must be **irrefutable** (enforced by exhaustiveness checking — refutable `let` emits `E0304`):

```gleam
let x = 42
let [first, ..rest] = xs // E0304: does not cover '[]'
```

When a script or test intentionally wants to abort with a clear source-span diagnostic on mismatch, use `let assert`:

```gleam
let assert .Some(u) = URL.parse("https://oxide.build/docs")
let assert .Summary(4, 30) = mu.summarize([1, 2, 3, 4])
```

Assertions can also be written directly inside tests or functions:

```gleam
assert classify(200) == "ok"
```

### Functions & Anonymous Closures

Top-level functions require explicit parameter types and return type:

```gleam
pub fn add(a: Int, b: Int) -> Int {
  a + b
}

pub fn identity(x: a) -> a {
  x
}
```

The last expression in a block is its return value. Anonymous functions (`fn(...) { ... }`) can omit parameter/return types when inferred from context:

```gleam
let doubled = [1, 2, 3] |> list.map(fn(x) { x * 2 })
```

Functions are first-class values. Module functions and refinement checks (`string.trim`, `mu.double`, `Port.check`) can also be passed directly without wrapping in a closure.

### Operator Precedence (Lowest to Highest)

| Precedence | Operators | Notes |
| --- | --- | --- |
| 1 | `\|>` | Pipeline (left-associative) |
| 2 | `\|\|` | Short-circuit logical OR |
| 3 | `&&` | Short-circuit logical AND |
| 4 | `==`, `!=`, `<`, `<=`, `>`, `>=` | Structural equality & ordering |
| 5 | `+`, `-` | Addition, string concat, subtraction |
| 6 | `*`, `/`, `%` | Multiplication, total Int div/mod |
| 7 | `!`, `-`, `try`, `fail` | Unary operators |
| 8 | `f(...)`, `.field`, `?` | Postfix call, field/op access, error propagation |

### Pipelines (`|>`)

`x |> f` passes `x` as the sole argument to `f(x)`.
`x |> f(a, b)` prepends `x` as the **first** argument: `f(x, a, b)`.

```gleam
let url = case URL.parse("https://oxide.build/docs") {
  .Some(u) ->
    u
    |> URL.with_pathname("/guide")
    |> URL.with_search_param("lang", "ox")
    |> URL.to_string
  .None -> "/"
}
```

---

## 7. Flow Control & Tail Recursion

### Exhaustive `case` Expressions

Every `case` expression must cover all possible values of its scrutinee type (`Bool`, `Nil`, `List`, `Option`, `Result`, custom sum types). Infinite types (`Int`, `Float`, `String`) require a wildcard `_` or binding arm. Missing patterns emit `E0304` with a concrete missing witness (e.g., `'.None'` or `'[]'`).

```gleam
pub fn classify(status: Int) -> String {
  case status {
    200 -> "ok"
    code if code >= 400 && code < 500 -> "client error: ${code}"
    code if code >= 500 -> "server error: ${code}"
    _ -> "other"
  }
}
```

Guarded arms (`pattern if guard -> body`) do **not** count toward exhaustiveness because guards are evaluated at runtime.

Supported patterns:
- Wildcard `_`
- Variable binding `x`
- Literals: `200`, `-1`, `"ok"`, `True`, `False`, `Nil`
- Variants: `.None`, `.Some(x)`, `.Formal(name)` (nested arbitrarily)
- Lists: `[]`, `[a]`, `[first, ..rest]`, `[first, .._]`

### Guaranteed Tail-Call Optimization

Iteration uses recursion instead of `for`/`while`:

```gleam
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

// Runs in constant stack space on both Blood VM and ES module JS:
let total = make_countdown(100_000, []) |> sum_tail(0)
```

- **Blood bytecode VM:** Tail-position calls (outside `provide` and `try` blocks) emit `OP_TAIL_CALL`, reusing the current call frame.
- **ES module JavaScript:** Self-tail-recursive functions compile to a labeled loop (`__tco: while (true) { ... continue __tco; }`), so 100k+ iterations never overflow the JS call stack.

*(Note: Direct recursion inside `provide` or `try` cannot be tail-called because the handler or catch frame must remain active until the call returns.)*

---

## 8. Effects, Failures & Capability Mocks

### Declaring & Using Effects

Effects are typed capability interfaces:

```gleam
pub effect Console {
  fn print(msg: String) -> Nil
  fn write(msg: String) -> Nil
  fn eprint(msg: String) -> Nil
  fn read_line() -> String
}
```

A function must declare every effect it performs in `needs { ... }`, and calling a function inherits its `needs` requirements. Missing effects emit `E0402`:

```gleam
pub fn greet_all(names: List(String)) -> Nil
  needs { Console }
{
  case names {
    [] -> Nil
    [first, ..rest] -> {
      Console.print("Hey, ${first}!")
      greet_all(rest)
    }
  }
}
```

### Typed Failures: `fails`, `fail`, `?`, and `try`

- **Declare failures:** `fails { ParseError }` or `fails { IoError, ParseError }`.
- **Raise a failure:** `fail .ParseError("bad port")`. Failing with an undeclared error type emits `E0403`.
- **Propagate (`?`):** Unwraps a fallible call or `Result(a, e)` value, forwarding any error to the caller's `fails` clause. Using `?` on an infallible expression emits `E0405`. Forgetting `?` or `try` on a fallible call emits `E0403`.
- **Catch (`try`):** Captures a fallible call into a matchable `Result(a, e)` (`.Ok(v)` / `.Err(e)`):

```gleam
let res = provide { Env: FakeEnv.single("PORT", "70000") } {
  try resolve_port()
}
let assert .Err(.ParseError(_)) = res
```

### Satisfying Effects (`provide`)

`provide` binds concrete handlers (custom handler literals or built-in deterministic mocks) for a lexical block, discharging those effects from the caller's `needs`:

```gleam
provide { Env: FakeEnv.single("PORT", "3000"), Console: BufferConsole } {
  main()?
}
```

You can also write custom inline effect handlers:

```gleam
pub effect Logger {
  fn log(msg: String) -> Nil
}

provide { Logger: { log: fn(msg: String) -> Nil { Console.print("[log] ${msg}") } } } {
  Logger.log("started")
}
```

Missing an operation in a custom handler emits `E0404`.

### Effect Polymorphism

Lowercase variables in `needs e` and `fails err` allow higher-order functions to work seamlessly with pure, effectful, and fallible callbacks:

```gleam
pub fn map(items: List(a), f: fn(a) -> b needs e fails err) -> List(b)
  needs e
  fails err
{
  case items {
    [] -> []
    [first, ..rest] -> [f(first)?, ..map(rest, f)?]
  }
}

// Pure call — no `needs` or `fails` required:
let pure = [1, 2, 3] |> map(fn(x: Int) -> Int { x * 10 })

// Fallible call — automatically propagates ParseError:
let ports = map(["80", "443"], parse_port)?
```

The standard library functions `list.map`, `list.filter`, `list.fold`, `list.each`, and `option.map` are all effect-polymorphic.

---

## 9. Modules & Testing

### Visibility & Imports

- Declarations are **private by default**. Use `pub` to export types, functions, and effects. Accessing a private declaration from another module emits `E0204`.
- **Import forms:**
  ```gleam
  import math_utils
  import math_utils as mu
  import sub.helpers as h
  import "greeter" as greeter          // npm package from node_modules
  import "./helper.js" as helper       // local ES module JS file
  import "https://esm.sh/pkg" as pkg   // browser CDN ES module URL
  ```
- **Resolution order for bare imports:**
  1. Relative `.oxi` file (`<importer_dir>/<path>.oxi`)
  2. Project-root `.oxi` files (`<root>/src/<path>.oxi`, `<root>/<path>.oxi`) if `oxide.toml` is found
  3. Built-in standard module (`int`, `float`, `string`, `list`, `map`, `option`, `html`, `json`, `uri`, `location`, `document`, `local_storage`, `session_storage`, `history`, `navigator`, `window`, `fetch`)
  4. npm package / `.d.ts` / JS module in `node_modules`
- **Circular imports** are a compile error (`E0201`).

### Entry Point

Every executable module run with `oxide run` must define `pub fn main() -> Nil` with zero parameters (optional `needs` / `fails` clauses allowed). Violations emit `E0501`.

### Built-in Tests

Top-level `test "name" { ... }` blocks are executed via `oxide test <path>`. Tests may use `assert`, `let assert`, `try`, `?`, and deterministic `provide` mocks:

```gleam
test "resolve_port fails on out-of-range PORT" {
  let res = provide { Env: FakeEnv.single("PORT", "70000") } {
    try resolve_port()
  }
  let assert .Err(.ParseError(_)) = res
}
```

---

## 10. Frontend JSX & HTML Rendering

Oxide supports JSX-like syntax as typed sugar over component function calls and intrinsic HTML/SVG elements returning `VNode` (aliased as `Html`).

### Component Calls

- **Component tags:** `PascalCase` tags (`<Header />`, `<Badge />`, `<NavBar />`) resolve to matching `snake_case` functions (`fn header`, `fn badge`, `fn nav_bar`) so user functions can **never** shadow standard HTML5 tags (`<header>`, `<footer>`, `<nav>`, `<button>`, `<table>`, `<input>`, etc.). Non-HTML lowercase tags also still resolve for backward compatibility.

```gleam
pub fn badge(label: String, count: Int, tone: Option(String)) -> VNode {
  let cls = case tone {
    .Some(t) -> "badge badge-${t}"
    .None -> "badge"
  }
  <span class={cls}>{"${label}: ${count}"}</span>
}

pub fn card(title: String, children: List(VNode)) -> VNode {
  <section class="card">
    <h2>{title}</h2>
    <div class="card-body">{..children}</div>
  </section>
}
```

Component prop rules (violations emit `E0307`):
- Props match parameter names **in any order** (`<badge count={3} label="Tasks" />`).
- Omitted parameters of type `Option(T)` automatically default to `.None`.
- Required missing props or unknown extra props are compile errors.
- Nested children bind to `children: List(T)`. Components without a `children` parameter cannot take children.
- Boolean shorthand `<input disabled />` passes `True`.

### Intrinsic HTML Elements, Fragments & Attributes

- **Fragments:** `<>...</>` groups sibling nodes without a wrapper element.
- **Children:** Accepts `VNode`, `Option(VNode)` (`.None` renders nothing), `String`, `Int`, `Float`, `Bool`, `Nil`, and list spreads `{..children}`.
- **Attributes:** Supports hyphenated attributes (`data-role="panel"`, `aria-label="Main"`), keyword attributes (`type="text"`), and JSX conveniences (`class_name`/`className` → `class`, `html_for`/`htmlFor` → `for`).
- **Event handlers:** `on_click`, `on-click`, or `onClick` accept `fn() -> Nil` or `fn(ev: Event) -> Nil` (with automatic `Event` parameter typing). Event handlers are omitted during HTML SSR and attached with `addEventListener` in the browser via `Dom.mount`.
- **HTML escaping & void tags:** Text and attribute values are automatically HTML-escaped; void tags (`input`, `img`, `br`, `hr`, `meta`, `link`, etc.) omit closing tags.
- **SSR:** `html.render_to_string(vnode)` renders identically on both the Blood VM and Node.js/Browser JS.

---

## 11. Browser Web APIs

Oxide includes built-in Web types and capability effects so frontend code typechecks and tests deterministically offline before running in the browser.

### Pure Web Helpers (No `needs` Required)

- **`URL`**: `URL.parse`, `URL.new`, `URL.parse_with_base`, `URL.search_param`, `URL.with_pathname`, `URL.with_search_param`, `URL.with_hash`, `URL.to_string`. Properties: `href`, `origin`, `protocol`, `host`, `hostname`, `port`, `pathname`, `search`, `hash`, `search_params`.
  *(Note: `URL.new(s)` returns `Option(URL)` so invalid URLs never throw hidden exceptions.)*
- **`URLSearchParams`**: `new`, `parse`, `get`, `get_all`, `has`, `set`, `append`, `delete`, `to_string`.
- **`Response`**: `status`, `ok`, `status_text`, `url`, `body`, `Response.header(resp, name) -> Option(String)`.
- **`Event`**: `event_type`, `value`, `checked`, `key`, `client_x`, `client_y`.
- **`json`**: `json.parse(s) -> Option(JsonValue)`, `json.stringify(v) -> String`.
- **`uri`**: `uri.encode_component(s) -> String`, `uri.decode_component(s) -> Option(String)`.

### Lowercase Browser Aliases

JS-familiar lowercase namespaces map directly to explicit Oxide effects:

| Lowercase Alias | Oxide Effect | Example |
| --- | --- | --- |
| `location.*` | `Location` | `location.pathname()`, `location.search_param("q")` |
| `document.*` | `Dom` | `document.set_title("Hi")`, `document.mount("#app", view)` |
| `local_storage.*` | `Storage` | `local_storage.get("theme")`, `local_storage.set("theme", "dark")` |
| `session_storage.*` | `Storage` | `session_storage.get("tok")` → `Storage.session_get("tok")` |
| `history.*` | `History` | `history.push_state("/about")` |
| `navigator.*` | `Navigator` | `navigator.user_agent()`, `navigator.on_line()` |
| `window.*` | `Window` | `window.inner_width()`, `window.set_timeout(100, cb)` |
| `fetch.*` | `Fetch` | `fetch.get("https://api.example.com")?` |

Using `location.pathname()` without `needs { Location }` (or `provide { Location: ... }`) fails with `E0402`.

### The `Web` Umbrella Capability

Ambient `.d.ts` globals (`btoa`, `atob`, `structured_clone`, etc.) require `needs { Web }`. Specific ambient vars (`location`, `document`, `local_storage`, `session_storage`, `history`, `navigator`, `window`) require their matching effect (`Location`, `Dom`, etc.).

---

## 12. JavaScript Transpilation (ES Modules Only)

Oxide compiles `.oxi` programs to clean, standalone **ES modules** (`import` / `export`). CommonJS (`require` / `module.exports`) is never emitted.

```sh
./bin/oxide build app.oxi --target js -o dist/app.js
./bin/oxide build app.oxi --target js -o dist/app.js
./bin/oxide build lib.oxi --lib -o dist/lib.js
./bin/oxide js app.oxi --stdout
```

Accepted `--target` values: `js` (default, ES modules for browser & Node.js), `blood` (`.blood` source), or `native` (standalone executable via Blood).

### Key Transpilation Properties

- **`pub fn` → `export function`**; private functions remain module-scoped.
- **Entry point:** When building a single file without `--lib` / `--no-autorun`, a `pub fn main()` call is emitted at the bottom of the root module.
- **Multi-module imports:** Oxide module graphs emit relative ES module imports (`import * as mu from "./math_utils.js";`).
- **TCO loops:** Self-tail-recursive functions emit `__tco: while (true) { ... continue __tco; }`.
- **Runtime prelude (`__ox`):** Embedded once per file (shared on `globalThis.__OXIDE_RT__`) providing persistent cons lists, structural equality, `Option`/`Result`/variant constructors, `try`/`fail` via `OxideFail`, `VNode` SSR + real browser `createDom`/`addEventListener`, host effect handlers for Browser & Node.js, and npm/`.d.ts` boundary helpers.
- **Browser HTML usage:**
  ```html
  <!doctype html>
  <div id="app"></div>
  <script type="module" src="./dist/frontend.js"></script>
  ```

---

## 13. npm, Local JS & TypeScript `.d.ts` Interop

Oxide resolves JavaScript modules from `node_modules`, relative paths, `node:*`, and browser CDN URLs, and includes a native TypeScript `.d.ts` parser for type-checking real Web and npm declarations.

### Automatic Web `.d.ts` Discovery

When loading a `.oxi` file, Oxide walks upward looking for `node_modules/@types/web` or `node_modules/typescript/lib/lib.dom.d.ts`. When found, it automatically parses ambient Web interfaces, inheritance hierarchies (e.g., `HTMLInputElement <: HTMLElement <: Element`), static/constructor objects (`URL`, `Headers`, `AbortController`), type aliases, and global functions (`btoa`, `atob`, etc.).

### What the `.d.ts` Parser Supports

- `interface` declarations with `extends` and declaration merging
- `class` declarations with `constructor` (exposed as `Class.new(...)`), methods, and getters
- `type` aliases and `enum` declarations
- `declare function`, `export function`, `export default function`, `export =`
- `declare var` / `const` / `let` (including inline constructor objects like `declare var URL: { new(...): URL; canParse(...): boolean; }`)
- `namespace` and `declare global { ... }` blocks
- Nullable unions `T | null | undefined` → `Option(T)`
- Arrays `T[]` / `Array<T>` / `ReadonlyArray<T>` / `NodeListOf<T>` → `List(T)`
- Records/Maps `Record<K, V>` / `Map<K, V>` → `Map(K, V)`
- Optional parameters, rest parameters (`...args`), and function overloads
- Recursive `export * from "./..."`, `export { ... } from "./..."`, and `/// <reference path="..." />`

### Calling npm Packages & Local JS Modules

```gleam
import "greeter" as greeter          // Typed via node_modules/greeter/package.json "types" (or @types/greeter)
import "tiny-js" as tiny             // Untyped JS npm package
import "./helper.js" as helper       // Local ES module JS file (sibling .d.ts used automatically if present)

pub fn main() -> Nil needs { Console } {
  let g = greeter.format_greeting("oxide", True)   // snake_case -> JS formatGreeting
  let d = greeter("world")                         // default function export
  let tag = option.unwrap_or(greeter.find_tag("ok"), "none")  // string | null -> Option(String)
  let c = greeter.Counter.new(10)                  // new greeter.Counter(10)
  let n = c.inc(5)
  let s = tiny.shout("js")                         // dynamic untyped JS call
  let h = helper.add_one(41)                       // relative import + snakeToCamel
  Console.print("${greeter.version}|${g}|${d}|${tag}|${n}|${s}|${h}")
}
```

### Runtime Marshaling (`__ox`)

When crossing the Oxide ↔ JS boundary:
- **Oxide → JS (`__ox.toJs`):** `.Some(v)` → unwrapped `v`, `.None` → `undefined`, `List(T)` → JS `Array`, `Map` → plain JS object, `JsonValue` → native JS value, callbacks wrapped recursively.
- **JS → Oxide (`__ox.fromJs`):** When `.d.ts` marks a return type nullable, `null`/`undefined` become `.None` and non-null values become `.Some(v)`. When `.d.ts` marks an array/iterable, it converts to an Oxide `List`.
- **Naming:** Oxide `snake_case` automatically resolves to JS `camelCase` at runtime (`format_greeting` → `formatGreeting`, `add_one` → `addOne`).
- **Execution target:** Common Web ops (`URL.can_parse`, `URL.parse`, `URLSearchParams.get`/`get_all`/`has`, `encodeURIComponent`/`decodeURIComponent`, `URL.to_json`) also run natively in the Blood VM. General JS/npm calls run on the ES module JS target (`oxide build`); invoking them in the Blood VM yields a clear runtime error pointing to `oxide build`.

---

## 14. Standard Library Reference

All standard modules are pure (no `needs`/`fails`) unless a callback passes effects via `needs e fails err`. They can be called directly (`string.trim(s)`) or imported with an alias (`import string as s`).

### `int`

| Function | Signature |
| --- | --- |
| `int.to_float` | `fn(Int) -> Float` |
| `int.to_string` | `fn(Int) -> String` |
| `int.parse` | `fn(String) -> Option(Int)` |
| `int.checked_div` | `fn(Int, Int) -> Option(Int)` |
| `int.checked_mod` | `fn(Int, Int) -> Option(Int)` |
| `int.abs` | `fn(Int) -> Int` |
| `int.min` | `fn(Int, Int) -> Int` |
| `int.max` | `fn(Int, Int) -> Int` |

### `float`

| Function | Signature |
| --- | --- |
| `float.round` | `fn(Float) -> Int` |
| `float.floor` | `fn(Float) -> Int` |
| `float.ceil` | `fn(Float) -> Int` |
| `float.to_int` | `fn(Float) -> Int` |
| `float.to_string` | `fn(Float) -> String` |
| `float.parse` | `fn(String) -> Option(Float)` |
| `float.abs` | `fn(Float) -> Float` |

### `string`

| Function | Signature |
| --- | --- |
| `string.len` | `fn(String) -> Int` (Unicode scalar count) |
| `string.byte_len` | `fn(String) -> Int` (UTF-8 byte length) |
| `string.to_graphemes` | `fn(String) -> List(String)` |
| `string.slice` | `fn(String, Int, Int) -> String` (`s, start, len`) |
| `string.bytes` | `fn(String) -> List(Int)` |
| `string.from_bytes` | `fn(List(Int)) -> Option(String)` |
| `string.trim` | `fn(String) -> String` |
| `string.split` | `fn(String, String) -> List(String)` |
| `string.join` | `fn(List(String), String) -> String` |
| `string.contains` | `fn(String, String) -> Bool` |
| `string.starts_with` | `fn(String, String) -> Bool` |
| `string.ends_with` | `fn(String, String) -> Bool` |
| `string.replace` | `fn(String, String, String) -> String` |
| `string.concat` | `fn(String, String) -> String` |
| `string.to_upper` | `fn(String) -> String` |
| `string.to_lower` | `fn(String) -> String` |

### `list`

| Function | Signature |
| --- | --- |
| `list.len` | `fn(List(a)) -> Int` |
| `list.is_empty` | `fn(List(a)) -> Bool` |
| `list.head` | `fn(List(a)) -> Option(a)` |
| `list.tail` | `fn(List(a)) -> Option(List(a))` |
| `list.get` | `fn(List(a), Int) -> Option(a)` |
| `list.reverse` | `fn(List(a)) -> List(a)` |
| `list.append` | `fn(List(a), List(a)) -> List(a)` |
| `list.contains` | `fn(List(a), a) -> Bool` |
| `list.range` | `fn(Int, Int) -> List(Int)` |
| `list.map` | `fn(List(a), fn(a) -> b needs e fails err) -> List(b) needs e fails err` |
| `list.filter` | `fn(List(a), fn(a) -> Bool needs e fails err) -> List(a) needs e fails err` |
| `list.fold` | `fn(List(a), b, fn(b, a) -> b needs e fails err) -> b needs e fails err` |
| `list.each` | `fn(List(a), fn(a) -> Nil needs e fails err) -> Nil needs e fails err` |

### `option`

| Function | Signature |
| --- | --- |
| `option.unwrap_or` | `fn(Option(a), a) -> a` |
| `option.is_some` | `fn(Option(a)) -> Bool` |
| `option.is_none` | `fn(Option(a)) -> Bool` |
| `option.map` | `fn(Option(a), fn(a) -> b needs e fails err) -> Option(b) needs e fails err` |

### `map`

| Function | Signature |
| --- | --- |
| `map.new` / `map.empty` | `fn() -> Map(k, v)` |
| `map.get` | `fn(Map(k, v), k) -> Option(v)` |
| `map.insert` | `fn(Map(k, v), k, v) -> Map(k, v)` |
| `map.remove` | `fn(Map(k, v), k) -> Map(k, v)` |
| `map.contains` | `fn(Map(k, v), k) -> Bool` |
| `map.size` | `fn(Map(k, v)) -> Int` |
| `map.keys` | `fn(Map(k, v)) -> List(k)` |
| `map.values` | `fn(Map(k, v)) -> List(v)` |

### Renderer-less UI & Elm Model (`ui` + `Renderer`)

Oxide borrows Ilha's `PaintOps` host seam and `@ilha/model`'s Elm-style architecture directly into the language. JSX produces a renderer-agnostic `View` tree (any lowercase tag, arbitrary attributes, `key`, `Fragment`, `ui.raw`), and all painting goes through the explicit `Renderer` effect:

```gleam
pub effect Renderer {
  fn create_element(tag: String) -> Node
  fn create_text(text: String) -> Node
  fn set_attr(el: Node, name: String, value: String) -> Nil
  fn remove_attr(el: Node, name: String) -> Nil
  fn place_children(parent: Node, children: List(Node)) -> Nil
  fn morph(parent: Node, children: List(Node), hydrate: Bool) -> Nil
  fn bind_event(el: Node, name: String, handler: fn(Event) -> Nil) -> Nil
  fn mount_root(target: String, children: List(Node)) -> Nil
}
```

A single immutable Elm component works identically on Web DOM (`WebRenderer`), Canvas, Native Desktop/Mobile UI, SSR (`ui.render_to_string`), JSON scene trees (`ui.render_to_json`), `TestRenderer`, or any custom `provide { Renderer: { ... } }` provider:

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

// Mount in the browser (or swap in a Canvas/Native/TUI renderer):
provide { Renderer: WebRenderer } {
  ui.mount("#app", 0, update, view)
}

// Test deterministically with zero DOM:
test "counter folds messages" {
  assert ui.simulate_model(0, update, [.Increment, .Increment, .Reset, .Increment]) == 1
  let v = ui.simulate(0, update, view, [.Increment, .Increment])
  assert string.contains(ui.render_to_string(v), "Count: 2")
}
```

`ui.mount` captures the active `Renderer` provider at mount time, so async event callbacks always repaint through the exact renderer (e.g., a custom Canvas or native UI bridge) that mounted the root.

### `ui`, `html`, `json`, `uri`

| Function | Signature |
| --- | --- |
| `ui.text` / `html.text` | `fn(String) -> View` |
| `ui.raw` | `fn(String) -> View` (trusted raw markup/payload) |
| `ui.none` / `html.none` | `fn() -> View` |
| `ui.fragment` / `html.fragment` | `fn(List(View)) -> View` |
| `ui.element` | `fn(String, Map(String, String), List(View)) -> View` |
| `ui.keyed` | `fn(String, View) -> View` |
| `ui.render_to_string` / `html.render_to_string` | `fn(View) -> String` |
| `ui.render_to_json` | `fn(View) -> String` (canonical scene tree JSON) |
| `ui.paint` | `fn(String, View) -> Nil needs { Renderer }` |
| `ui.mount` | `fn(String, m, fn(m, msg) -> m needs e fails err, fn(m, fn(msg) -> Nil) -> View) -> Nil needs { Renderer, e } fails err` |
| `ui.simulate` | `fn(m, fn(m, msg) -> m needs e fails err, fn(m, fn(msg) -> Nil) -> View, List(msg)) -> View needs e fails err` |
| `ui.simulate_model` | `fn(m, fn(m, msg) -> m needs e fails err, List(msg)) -> m needs e fails err` |
### `redacted`, `duration`, `schedule`, `retry`, `resource`, `config`, `schema`

Effect-inspired modules for secret safety, unit-safe time, deterministic retries, cleanup scopes, typed env config, and JSON decoding:

| Module | Functions |
| --- | --- |
| `redacted` | `make(a) -> Redacted(a)`, `value(Redacted(a)) -> a`, `map(Redacted(a), fn(a) -> b needs e fails err) -> Redacted(b)` (formats/interpolates as `"<redacted>"`) |
| `duration` | `zero`, `millis(Int)`, `seconds(Int)`, `minutes(Int)`, `hours(Int)`, `to_millis`, `to_seconds`, `add`, `min`, `max`, `format` |
| `schedule` | `once`, `recurs(Int)`, `spaced(Duration)`, `exponential(Duration)`, `max_attempts(Schedule, Int)`, `max_delay(Schedule, Duration)`, `delays(Schedule) -> List(Duration)` |
| `retry` | `run(Schedule, fn() -> a needs e fails err) -> a needs { Clock, e } fails err`, `with_fallback(Schedule, thunk, fallback) -> a needs { Clock, e }` |
| `resource` | `use(acquire, release, body)` (independent `e1`/`e2`/`e3`, `err1`/`err3`; always runs `release` even on failure), `ensuring(finalizer, body)` |
| `config` | `string`, `string_or`, `int`, `int_or`, `float`, `bool`, `redacted`, `all_missing(List(String))` (`needs { Env }`) |
| `schema` | `string`, `int`, `float`, `bool`, `field`, `optional_field`, `string_in_range`, `int_in_range`, `list`, `decode(raw_json, decoder)` (`fails { ParseError }`) |

### `json`, `uri`

| Function | Signature |
| --- | --- |
| `json.parse` | `fn(String) -> Option(JsonValue)` |
| `json.stringify` | `fn(JsonValue) -> String` |
| `uri.encode_component` | `fn(String) -> String` |
| `uri.decode_component` | `fn(String) -> Option(String)` |

---

## 15. Effects & Deterministic Mocks Reference

| Effect | Operations | Built-in Mock Providers |
| --- | --- | --- |
| `Console` | `print(String)`, `write(String)`, `eprint(String)`, `read_line() -> String` | `BufferConsole`, `BufferConsole.new()`, `BufferConsole.with_inputs(List(String))` |
| `Fs` | `read_text(String) -> String fails { IoError }`, `write_text(String, String) fails { IoError }`, `exists(String) -> Bool`, `list_dir(String) -> List(String) fails { IoError }` | `MemFs`, `MemFs.empty()`, `MemFs.single(path, content)`, `MemFs.from_map(map)` |
| `Clock` | `now_ms() -> Int`, `monotonic_ns() -> Int` | `FakeClock`, `FakeClock.fixed(ms)`, `FakeClock.step(start_ms, step_ms)` |
| `Env` | `get(String) -> Option(String)`, `args() -> List(String)` | `FakeEnv`, `FakeEnv.empty()`, `FakeEnv.single(k, v)`, `FakeEnv.from_map(map)` |
| `Http` | `get(String) -> String fails { HttpError }`, `post(String, String) -> String fails { HttpError }` | `FakeHttp`, `FakeHttp.fixed(body)`, `FakeHttp.from_map(routes)` |
| `Location` | `href`, `origin`, `protocol`, `host`, `hostname`, `port`, `pathname`, `search`, `hash`, `url() -> Option(URL)`, `search_param(String) -> Option(String)`, `assign(String)`, `replace(String)`, `reload()` | `FakeLocation`, `FakeLocation.at(url)` |
| `Dom` | `mount(sel, vnode)`, `title`, `set_title`, `query_selector`, `get_element_by_id`, `text_content`, `set_text_content`, `get_attribute`, `set_attribute`, `value`, `set_value`, `focus`, `prevent_default`, `stop_propagation` | `FakeDom`, `FakeDom.new()` |
| `Storage` | `get`, `set`, `remove`, `clear`, `session_get`, `session_set`, `session_remove`, `session_clear` | `FakeStorage`, `FakeStorage.empty()`, `FakeStorage.from_map(map)` |
| `History` | `push_state`, `replace_state`, `back`, `forward` | `FakeHistory`, `FakeHistory.new()` |
| `Navigator` | `user_agent`, `language`, `on_line`, `clipboard_write` | `FakeNavigator`, `FakeNavigator.new()` |
| `Window` | `inner_width`, `inner_height`, `scroll_to`, `alert`, `confirm`, `prompt`, `set_timeout`, `clear_timeout`, `request_animation_frame` | `FakeWindow`, `FakeWindow.new()` |
| `Fetch` | `get(url) -> Response fails { HttpError }`, `post_json(url, body) -> Response fails { HttpError }` | `FakeFetch`, `FakeFetch.fixed(status, body)` |
| `Renderer` | `create_element(tag) -> Node`, `create_text(text) -> Node`, `set_attr(el, name, value)`, `remove_attr(el, name)`, `place_children(parent, children)`, `morph(parent, children, hydrate)`, `bind_event(el, name, handler)`, `mount_root(target, children)` | `WebRenderer`, `SsrRenderer`, `TestRenderer`, `JsonRenderer` |
| `Web` | Umbrella capability for ambient `.d.ts` globals (`btoa`, `atob`, etc.) | `FakeWeb` |

---

## 16. CLI Reference

| Command | Behavior |
| --- | --- |
| `oxide run <file.oxi> [args...]` | Compile to bytecode and execute `pub fn main() -> Nil` on the Blood VM. |
| `oxide build <path> [-o <out>] [--target js\|blood\|native] [--lib] [--stdout]` | Transpile `.oxi` to ES module `.js` (default), native `.blood` source, or compile a standalone native binary via Blood. |
| `oxide js <path> [-o <out>] [--stdout] [--lib]` | Alias for `oxide build`. |
| `oxide check [--json] <path>` | Run type, effect, exhaustiveness, refinement, and `.d.ts` checks without executing. |
| `oxide fmt [--check] <path>` | Format `.oxi` files into canonical 2-space style (`--check` exits `1` if changes are needed). |
| `oxide test <path>` | Execute all top-level `test "..." { ... }` blocks in the target file or directory. |
| `oxide --version` / `-V` | Print the compiler version (`oxide 0.1.0`). |
| `oxide --help` / `-h` | Print CLI usage summary. |

---

## 17. Diagnostics Reference (`--json` & Error Codes)

### JSON Output Schema

`oxide check --json <path>` prints a JSON array (empty `[]` when clean, exit code `0`; non-empty exits `1`):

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

### Error Code Index

| Code | Category | Meaning |
| --- | --- | --- |
| `E0100` | Lexical | Invalid UTF-8, unterminated literal, or integer literal overflow. |
| `E0101` | Naming | Identifier violates `snake_case` (value/fn/JSX tag) or `PascalCase` (type/variant/effect). |
| `E0102` | Syntax | Parse error (unexpected token, missing delimiter, variant pattern missing `.`, interpolation in pattern/import). |
| `E0103` | Disallowed | Forbidden construct (`if`/`else` statement, `for`, `while`, `mut`, `return`, raw `s[i]` indexing). |
| `E0201` | Modules | Circular import cycle detected. |
| `E0202` | Modules | Module, npm package, JS file, or `.d.ts` declaration not found / unreadable. |
| `E0203` | Resolution | Unbound identifier, unknown type/variant/effect/module/field/method, or use of `null`/`undefined`. |
| `E0204` | Visibility | Accessing a private type, function, or effect from another module. |
| `E0205` | Declarations | Duplicate type or function declaration in the same module. |
| `E0301` | Types | Type mismatch, implicit numeric coercion (`Int` vs `Float`), invalid operand or interpolation type. |
| `E0302` | Equality | Structural equality (`==` / `!=`) attempted on a function or handler value. |
| `E0303` | Arity | Wrong number of function, variant, type, or `.d.ts` arguments. |
| `E0304` | Patterns | Non-exhaustive `case` expression or refutable `let` binding. |
| `E0305` | Refinements | Compile-time literal violates a type's `where` predicate. |
| `E0306` | Refinements | Unvalidated base value passed where a refined type is expected (use `T.check(...)`). |
| `E0307` | JSX | Missing required prop, unknown prop, invalid `children` parameter, or unexpected children. |
| `E0401` | Effects | Unknown effect or undeclared effect/failure variable in signature. |
| `E0402` | Effects | Effect performed without declaring it in `needs` or satisfying it via `provide`. |
| `E0403` | Failures | Unhandled fallible call (missing `?`/`try`) or failing with an undeclared error type. |
| `E0404` | Handlers | Invalid handler expression or handler missing a required effect operation. |
| `E0405` | Failures | `?` applied to an infallible expression that is not a `Result(a, e)`. |
| `E0406` | Failures | Single `try` block catches multiple distinct failure types (wrap each call separately). |
| `E0500` | CLI | Missing CLI path argument (in `--json` mode). |
| `E0501` | Entry Point | Missing, private, or parameterized `pub fn main() -> Nil` in `oxide run`. |

---

## 18. Formal Grammar (EBNF)

```ebnf
module        = { import_decl | type_decl | effect_decl | fn_decl | test_decl } ;

import_decl   = "import" ( STRING | module_path ) [ "as" IDENT ] ;
module_path   = IDENT { "." IDENT } ;

type_decl     = [ "pub" ] "type" TYPE_IDENT [ type_params ] (
                  "=" type_expr [ "where" expr ]
                | "{" { variant_decl } "}"
                ) ;
variant_decl  = TYPE_IDENT [ "(" type_list ")" ] ;
type_params   = "(" ( TYPE_IDENT | IDENT ) { "," ( TYPE_IDENT | IDENT ) } ")" ;
type_list     = type_expr { "," type_expr } ;
type_expr     = [ IDENT "." ] TYPE_IDENT [ "(" type_list ")" ]
              | "fn" "(" [ type_list ] ")" "->" type_expr [ effect_clause ]
              | IDENT ;

effect_decl   = [ "pub" ] "effect" TYPE_IDENT "{" { op_decl } "}" ;
op_decl       = "fn" IDENT "(" [ param_list ] ")" "->" type_expr [ effect_clause ] ;
effect_clause = [ "needs" ( "{" type_list "}" | IDENT ) ]
                [ "fails" ( "{" type_list "}" | IDENT ) ] ;

fn_decl       = [ "pub" ] "fn" IDENT [ type_params ] "(" [ param_list ] ")"
                "->" type_expr [ effect_clause ] block ;
param_list    = param { "," param } ;
param         = IDENT ":" type_expr ;

test_decl     = "test" STRING block ;

block         = "{" { stmt } [ expr ] "}" ;
stmt          = "let" [ "assert" ] pattern "=" expr
              | "assert" expr
              | expr ;

expr          = pipe_expr ;
pipe_expr     = logic_expr { "|>" logic_expr } ;
logic_expr    = cmp_expr { ( "&&" | "||" ) cmp_expr } ;
cmp_expr      = add_expr { ( "==" | "!=" | "<" | "<=" | ">" | ">=" ) add_expr } ;
add_expr      = mul_expr { ( "+" | "-" ) mul_expr } ;
mul_expr      = unary_expr { ( "*" | "/" | "%" ) unary_expr } ;
unary_expr    = [ "!" | "-" | "try" | "fail" ] postfix_expr ;
postfix_expr  = primary { call_args | "." ( IDENT | TYPE_IDENT ) | "?" } ;

call_args     = "(" [ expr { "," expr } ] ")" ;
primary       = INT | FLOAT | STRING | BOOL | "Nil"
              | IDENT | TYPE_IDENT
              | "." TYPE_IDENT [ call_args ]
              | list_lit
              | fn_lit
              | handler_lit
              | case_expr
              | provide_expr
              | jsx_expr
              | block
              | "(" expr ")" ;

list_lit      = "[" [ expr { "," expr } [ ".." expr ] ] "]" ;
fn_lit        = "fn" "(" [ param_list ] ")" [ "->" type_expr ] [ effect_clause ] block ;
handler_lit   = "{" [ IDENT ":" expr { "," IDENT ":" expr } ] "}" ;
case_expr     = "case" expr "{" { case_arm } "}" ;
case_arm      = pattern [ "if" expr ] "->" expr ;
provide_expr  = "provide" "{" provider_list "}" block ;
provider_list = provider { "," provider } ;
provider      = TYPE_IDENT ":" expr ;

jsx_expr      = "<>" { jsx_child } "</>"
              | "<" jsx_tag { jsx_attr } ( "/>" | ">" { jsx_child } "</" jsx_tag ">" ) ;
jsx_tag       = [ IDENT "." ] ( IDENT | TYPE_IDENT ) ;
jsx_attr      = jsx_attr_name [ "=" ( STRING | "{" expr "}" ) ] ;
jsx_child     = jsx_expr
              | "{" ".." expr "}"
              | "{" expr "}"
              | JSX_TEXT ;

pattern       = "_"
              | [ "-" ] INT | STRING | BOOL | "Nil"
              | IDENT
              | "." TYPE_IDENT [ "(" pat_list ")" ]
              | "[" [ pat_list [ "," ".." ( IDENT | "_" ) ] ] "]" ;
pat_list      = pattern { "," pattern } ;
```

---

## 19. Host Compiler & Runtime Architecture

```
.oxi source ─► Lexer ─► Parser ─► Module Loader (+ node_modules / .d.ts) ─► Checker
                                                                            │
                                                      ┌─────────────────────┴─────────────────────┐
                                                      ▼                                           ▼
                                             Bytecode Codegen                              ES Module JS Gen
                                                      │                                           │
                                                      ▼                                           ▼
                                        Blood Stack VM (OP_TAIL_CALL)               .js ES Modules (Browser / Node)
```

| File | Responsibility |
| --- | --- |
| `src/diag.blood` | `Span`, `SourceMap`, human & `--json` diagnostic formatting |
| `src/ast.blood` | AST nodes with spans, dense expression IDs, JSX & npm import nodes |
| `src/lexer.blood` | UTF-8 lexer, `snake_case`/`PascalCase` checks, `${expr}` interpolation, `"""..."""` dedent |
| `src/parser.blood` | Recursive-descent declarations/patterns, Pratt expressions, JSX, `import "spec"` |
| `src/dts.blood` | TypeScript `.d.ts` lexer/parser, `node_modules` / local JS / `@types/web` / `lib.dom.d.ts` resolver |
| `src/dts_check.blood` | `.d.ts` → Oxide `Ty` lowering, `Option(T)` nullables, interface hierarchy subtyping |
| `src/loader.blood` | Multi-file topological loader, circular import detection (`E0201`), `.d.ts` discovery |
| `src/types.blood` | Type representation, unification, effect/failure rows, compile-time `where` evaluator |
| `src/check.blood` | HM inference, `needs`/`fails` checks, effect polymorphism, Maranget exhaustiveness, JSX & `.d.ts` checks |
| `src/codegen.blood` | Stack bytecode compiler with guaranteed `OP_TAIL_CALL` emission |
| `src/vm.blood` | Stack VM with `Copy` arenas, O(1) persistent lists, native Blood handlers & mocks |
| `src/web_vm.blood` | Pure `URL`/`URLSearchParams`/`json`/`uri`, VNode HTML SSR, and deterministic Web mocks |
| `src/bloodgen.blood` | Native Blood (`0.0.25`) transpiler (`--target blood` / `--target native`, `loop` TCO, direct `blood:*` calls) |
| `src/jsgen.blood` | ES module JS transpiler (`__tco` loops, DOM runtime, `__ox` npm/`.d.ts` interop) |
| `src/fmt.blood` | Single-style canonical 2-space `.oxi` formatter with comment preservation |
| `src/main.blood` | `oxide` CLI (`run`, `build`/`js`, `check [--json]`, `fmt`, `test`) |
| `src/oxide_tests.blood` | Blood unit & integration test suite |
