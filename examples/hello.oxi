// Example Oxide program demonstrating sum types, exhaustive case,
// guards, pipelines, Console effect, and 100k-item tail recursion.
pub type Greeting {
  Formal(String)
  Casual(String)
}

pub fn render_greeting(g: Greeting) -> String {
  case g {
    .Formal(name) -> "Good day, ${name}."
    .Casual(name) -> "Hey, ${name}!"
  }
}

pub fn classify(status: Int) -> String {
  case status {
    200 -> "ok"
    code if code >= 400 && code < 500 -> "client error: ${code}"
    code if code >= 500 -> "server error: ${code}"
    _ -> "other"
  }
}

pub fn greet_all(names: List(String)) -> Nil
  needs { Console }
{
  case names {
    [] -> Nil
    [first, ..rest] -> {
      Console.print(render_greeting(.Casual(first)))
      greet_all(rest)
    }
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

pub fn main() -> Nil
  needs { Console }
{
  greet_all(["Ada", "Grace", "Alan"])
  Console.print(classify(200))
  Console.print(classify(404))
  let total = make_countdown(100_000, []) |> sum_tail(0)
  Console.print("100k sum = ${total}")
}

test "classify status codes" {
  assert classify(200) == "ok"
  assert classify(404) == "client error: 404"
  assert classify(503) == "server error: 503"
  assert classify(302) == "other"
}

test "greet_all works under deterministic BufferConsole" {
  provide { Console: BufferConsole } {
    greet_all(["Ada", "Grace"])
  }
}
