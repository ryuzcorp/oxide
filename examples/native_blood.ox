// Native Blood target example (`--target blood` / `--target native`):
// Uses `import "blood:..."` to call Blood's real standard library directly
// with zero VM or marshaling overhead!
import "blood:std.path" as path
import "blood:std.num" as num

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

pub fn sum_tail(n: Int, acc: Int) -> Int {
  case n {
    0 -> acc
    k -> sum_tail(k - 1, acc + k)
  }
}

pub fn main() -> Nil
  needs { Console }
{
  let joined = path.join("src", "main.ox")
  let parsed = try num.parse_i64("42")
  Console.print(render_greeting(.Casual("Blood")))
  Console.print("path=${joined}")
  Console.print("sum_100k=${sum_tail(100_000, 0)}")
  case parsed {
    .Ok(v) -> Console.print("parsed=${v}")
    .Err(_) -> Console.print("parsed=err")
  }
}
