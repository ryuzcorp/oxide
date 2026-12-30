// Conformance 01: exhaustive case, guards, tail-position guards, total Int div/mod
pub fn classify(status: Int) -> String {
  case status {
    200 -> "ok"
    code if code >= 400 && code < 500 -> "client:${code}"
    code if code >= 500 -> "server:${code}"
    _ -> "other:${status}"
  }
}

pub fn classify_tail(status: Int, tries: Int) -> String {
  case status {
    200 -> "ok:${tries}"
    code if code >= 400 && code < 500 -> classify_tail(200, tries + 1)
    code if code >= 500 -> "server:${code}"
    _ -> "other:${status}"
  }
}

pub fn main() -> Nil
  needs { Console }
{
  Console.print("${classify(200)}|${classify(404)}|${classify(503)}|${classify(302)}")
  Console.print("${classify_tail(404, 0)}|${classify_tail(503, 0)}|${classify_tail(302, 0)}")
  Console.print("div0=${10 / 0}|mod0=${10 % 0}")
}
