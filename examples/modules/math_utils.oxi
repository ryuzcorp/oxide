pub type Stats {
  Summary(Int, Int)
}

fn square(x: Int) -> Int {
  x * x
}

pub fn sum_squares(xs: List(Int)) -> Int {
  xs |> list.map(square) |> list.fold(0, fn(acc: Int, x: Int) -> Int {
    acc + x
  })
}

pub fn summarize(xs: List(Int)) -> Stats {
  .Summary(list.len(xs), sum_squares(xs))
}
