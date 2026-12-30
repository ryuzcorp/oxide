// Conformance 02: 100k-item TCO list construction and fold (O(N) on VM, JS, AND native Blood!)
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
  let total = make_countdown(100_000, []) |> sum_tail(0)
  Console.print("100k=${total}")
}
