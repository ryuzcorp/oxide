// Renderer-less Elm-style UI in Oxide:
// - One immutable `Model` + exhaustive `Msg` (`update` + `view`)
// - Works with Web DOM (`WebRenderer`), SSR (`ui.render_to_string`),
//   JSON scene trees (`ui.render_to_json` for Canvas / Native Desktop / Mobile),
//   built-in `TestRenderer`, or any custom `provide { Renderer: { ... } }` handler.
pub type Msg {
  Increment
  Decrement
  Reset
}

pub fn init() -> Int {
  0
}

pub fn update(count: Int, msg: Msg) -> Int {
  case msg {
    .Increment -> count + 1
    .Decrement -> count - 1
    .Reset -> 0
  }
}

pub fn view(count: Int, send: fn(Msg) -> Nil) -> View {
  <row gap={8} padding={12}>
    <button key="dec" on_click={fn() -> Nil {
      send(.Decrement)
    }}>{"-"}</button>
    <text key="val">{"Count: ${count}"}</text>
    <button key="inc" on_click={fn() -> Nil {
      send(.Increment)
    }}>{"+"}</button>
    <button key="rst" on_click={fn() -> Nil {
      send(.Reset)
    }}>{"Reset"}</button>
  </row>
}

pub fn main() -> Nil
  needs { Console }
{
  let final_view = ui.simulate(init(), update, view, [.Increment, .Increment, .Increment, .Decrement])
  Console.print("ssr=" + ui.render_to_string(final_view))
  Console.print("json=" + ui.render_to_json(final_view))
  provide { Renderer: TestRenderer } {
    ui.mount("#app", init(), update, view)
  }
}

test "Elm counter folds messages without any DOM" {
  let model = ui.simulate_model(init(), update, [.Increment, .Increment, .Reset, .Increment])
  assert model == 1
  let v = ui.simulate(init(), update, view, [.Increment, .Increment])
  assert string.contains(ui.render_to_string(v), "Count: 2")
  assert string.contains(ui.render_to_json(v), "\"tag\":\"row\"")
  assert string.contains(ui.render_to_json(v), "\"key\":\"inc\"")
}

test "ui.mount works with built-in TestRenderer and WebRenderer" {
  provide { Renderer: TestRenderer } {
    ui.mount("#app", init(), update, view)
  }
  provide { Renderer: WebRenderer } {
    ui.paint("#app", view(5, fn(_m: Msg) -> Nil {
      Nil
    }))
  }
}
