// Conformance 03: closure effect inference (no verbose annotations on inline callbacks!)
pub fn main() -> Nil
  needs { Console }
{
  let _ = ["a", "b", "c"] |> list.map(fn(x: String) -> String {
    Console.print("item:${x}")
    x
  })
  let out = provide { Clock: FakeClock.step(0, 5) } {
    retry.with_fallback(schedule.recurs(2), fn() {
      fail .ParseError("transient")
    }, "fallback-ok")
  }
  Console.print(out)
}
