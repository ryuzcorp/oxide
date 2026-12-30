import math_utils as mu

pub fn main() -> Nil
  needs { Console }
{
  let s = mu.summarize([1, 2, 3, 4])
  case s {
    .Summary(count, sq_sum) -> Console.print("count=${count}, sum_sq=${sq_sum}")
  }
}

test "multi-module sum_squares and summarize" {
  assert mu.sum_squares([1, 2, 3]) == 14
  let assert .Summary(4, 30) = mu.summarize([1, 2, 3, 4])
}
