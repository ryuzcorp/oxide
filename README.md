# Oxide (`v0.1`)

Explicit, unambiguous scripting language (`oxide.build`, `.ox`) implemented in **Blood** (`blood-lang.org`).

## Build & Test (Blood host)

```sh
blood check
blood test
blood build oxide.main -o bin/oxide --opt 2
```

## CLI Usage

```sh
./bin/oxide run examples/hello.ox
./bin/oxide run examples/ports.ox
PORT=9090 ./bin/oxide run examples/ports.ox
./bin/oxide build examples/frontend.ox --target browser -o dist/frontend.js
./bin/oxide js examples/hello.ox -o dist/hello.js
./bin/oxide build examples/modules/app.ox --lib -o dist/modules
./bin/oxide check examples
./bin/oxide check --json examples
./bin/oxide fmt examples
./bin/oxide test examples
```

## JavaScript / Browser Target, JSX & npm `.d.ts` Interop

- **ES Modules only:** `oxide build` / `oxide js` (`--target js|javascript|browser|web|esm`, `--lib`, `--stdout`) emits pure ES module JavaScript (`import` / `export`, never CommonJS `require` / `module.exports`). Self-tail-recursive functions compile to `__tco: while (true) { continue __tco; }`.
- **JSX syntax:** Supports component calls (`<badge label="Stars" count={42} />`, `<ui.button />`), default `Option` props, children & `{..spread}` children, fragments (`<>...</>`), and intrinsic HTML/SVG elements with `class`, `class_name`/`className`, hyphenated attributes (`data-*`, `aria-*`), and `on_click` / `on-click` / `onClick` handlers.
- **Web API typings & `.d.ts`:** Includes built-in `URL`, `URLSearchParams`, `Location`, `Dom`, `Storage`, `History`, `Navigator`, `Window`, `Fetch`, `Event`, `Response`, `VNode` / `html`, `json`, and `uri` with deterministic `Fake*` mocks for `oxide test`. When `node_modules/@types/web` or `node_modules/typescript/lib/lib.dom.d.ts` is present, Oxide automatically parses ambient Web `.d.ts` declarations (interfaces, inheritance, static constructors, nullable `T | null | undefined` mapped to `Option(T)`).
- **npm & JS module calls:** Import typed npm packages (`import "pkg" as pkg`), DefinitelyTyped `@types/<pkg>`, untyped npm packages, local `.js`/`.mjs` files (`import "./helper.js" as helper`), `node:*`, or browser CDN ESM URLs. Oxide supports named/default exports, class constructors (`pkg.Counter.new(...)`), `snake_case` <-> `camelCase` binding resolution, and runtime `Option`/`List` boundary conversion.

## Architecture

- `src/diag.blood` — `Span`, `SourceMap`, human & machine-readable (`--json`) diagnostics
- `src/ast.blood` — Oxide AST with per-node source spans, dense expression IDs, JSX nodes, and npm/JS string imports
- `src/lexer.blood` — UTF-8 lexer with `snake_case`/`PascalCase` checks, `${expr}` interpolation, and multiline `"""..."""` indent stripping
- `src/parser.blood` — Recursive-descent declarations/patterns + Pratt expression/pipeline parser + JSX + `import "spec" [as alias]`
- `src/dts.blood` & `src/dts_check.blood` — TypeScript `.d.ts` parser, `node_modules` / local `.js` / `@types/web` / `lib.dom.d.ts` resolver, interface hierarchy subtyping, and `Option(T)` nullable lowering
- `src/loader.blood` — Multi-file module loader with topological ordering, circular import detection (`E0201`), and npm/JS/`.d.ts` discovery
- `src/types.blood` & `src/check.blood` — Hindley-Milner local inference, strict `needs`/`fails` subset checking, effect polymorphism (`needs e fails err`), Maranget `case` exhaustiveness & irrefutable `let` checking, compile-time + `.check` `where` refinements, JSX prop checking, and `.d.ts`/npm type checking
- `src/codegen.blood` — Stack-based bytecode compiler with guaranteed `OP_TAIL_CALL` emission
- `src/jsgen.blood` — ES module JavaScript/browser transpiler with `__tco` loops, VNode/DOM runtime, and npm/`.d.ts` interop helpers (`__ox.npmCall`, `__ox.npmNew`, `__ox.dtsStatic`, `__ox.dtsMethod`, `toJs`/`fromJs`)
- `src/vm.blood` & `src/web_vm.blood` — Stack bytecode VM with `Copy` arena values, O(1) persistent lists, native Blood host handlers (`Console`, `Fs`, `Clock`, `Env`, `Http`, `Fetch`), VNode HTML SSR, pure `URL`/`URLSearchParams`/`json`/`uri`, and deterministic test mocks
- `src/fmt.blood` — Single-style canonical `.ox` formatter with comment preservation and JSX support
- `src/main.blood` — `oxide` CLI (`run`, `build`/`js`, `check [--json]`, `fmt`, `test`)
- `src/oxide_tests.blood` — Blood unit & integration test suite (18/18 tests covering TCO, effects, refinements, JSX, Web APIs, `.d.ts`, real `lib.dom.d.ts`, npm modules, and ES module output)
