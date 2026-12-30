// Conformance 04: PascalCase JSX components never shadow intrinsic HTML tags (`<header>`, `<button>`)
pub fn header(title: String) -> View {
  <header class="site-header">{title}</header>
}

pub fn button(label: String, on_click: fn() -> Nil) -> View {
  <button class="btn" on_click={on_click}>{label}</button>
}

pub fn view(count: Int, send: fn(String) -> Nil) -> View {
  <div class="app">
    <Header title="Oxide" />
    <Button label="Count: ${count}" on_click={fn() -> Nil {
      send("inc")
    }} />
  </div>
}

pub fn main() -> Nil
  needs { Console }
{
  let v = ui.simulate(0, fn(n: Int, _m: String) -> Int {
    n + 1
  }, view, ["inc", "inc"])
  Console.print(ui.render_to_string(v))
}
