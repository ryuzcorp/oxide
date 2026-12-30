// Example demonstrating refined types (`where` + `.check`),
// typed failures (`fails`/`fail`/`?`/`try`), `provide` mocks,
// and effect-polymorphic higher-order functions.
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

pub fn resolve_port() -> Port
  needs { Env }
  fails { ParseError }
{
  case Env.get("PORT") {
    .None -> 8080
    .Some(raw) -> parse_port(raw)?
  }
}

pub fn map(items: List(a), f: fn(a) -> b needs e fails err) -> List(b)
  needs e
  fails err
{
  case items {
    [] -> []
    [first, ..rest] -> [f(first)?, ..map(rest, f)?]
  }
}

pub fn main() -> Nil
  needs { Env, Console }
  fails { ParseError }
{
  let port = resolve_port()?
  Console.print("Listening on port ${port}")
}

test "resolve_port defaults to 8080 when PORT is unset" {
  let port = provide { Env: FakeEnv } {
    resolve_port()?
  }
  assert port == 8080
}

test "resolve_port parses valid PORT env var" {
  let port = provide { Env: FakeEnv.single("PORT", "3000") } {
    resolve_port()?
  }
  assert port == 3000
}

test "resolve_port fails on out-of-range PORT" {
  let res = provide { Env: FakeEnv.single("PORT", "70000") } {
    try resolve_port()
  }
  let assert .Err(.ParseError(_)) = res
}

test "main runs deterministically with provide mocks" {
  provide { Env: FakeEnv, Console: BufferConsole } {
    main()?
  }
}

test "effect-polymorphic map works with pure and fallible functions" {
  let pure = [1, 2, 3] |> map(fn(x: Int) -> Int {
    x * 10
  })
  assert pure == [10, 20, 30]
  let ports = map(["80", "443"], parse_port)?
  assert list.len(ports) == 2
}
