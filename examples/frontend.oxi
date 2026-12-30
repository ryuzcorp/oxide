// Frontend & Browser Web API showcase in Oxide:
// - JSX-like syntax for typed component function calls & intrinsic HTML elements
// - Pure `URL` and `URLSearchParams` Web APIs
// - Explicit browser capabilities (`Location` / `location`, `Storage` / `local_storage`, `Dom` / `document`)
pub fn badge(label: String, count: Int, tone: Option(String)) -> VNode {
  let cls = case tone {
    .Some(t) -> "badge badge-${t}"
    .None -> "badge"
  }
  <span class={cls}>{"${label}: ${count}"}</span>
}

pub fn card(title: String, children: List(VNode)) -> VNode {
  <section class="card">
    <h2>{title}</h2>
    <div class="card-body">{..children}</div>
  </section>
}

pub fn nav_bar(current_path: String) -> VNode {
  let docs_url = case URL.parse("https://oxide.build/docs") {
    .Some(u) -> u |> URL.with_pathname(current_path) |> URL.with_search_param("lang", "ox") |> URL.to_string
    .None -> "/"
  }
  <nav aria-label="Main">
    <a href={docs_url}>{"Docs (${current_path})"}</a>
  </nav>
}

pub fn app_view() -> VNode
  needs { Location, Storage }
{
  let path = location.pathname()
  let theme = case local_storage.get("theme") {
    .Some(t) -> t
    .None -> "light"
  }
  <>
    <nav_bar current_path={path} />
    <card title="Oxide Frontend (${theme})">
      <badge count={42} label="Components" />
      <badge label="Warnings" count={0} tone={.Some("ok")} />
      <input type="text" placeholder="Filter..." disabled />
    </card>
  </>
}

pub fn main() -> Nil
  needs { Location, Storage, Dom, Console }
{
  let view = provide { Location: FakeLocation.at("https://oxide.build/playground?tab=jsx#preview"), Storage: FakeStorage.from_map(map.insert(map.new(), "theme", "dark")) } {
    app_view()
  }
  Dom.mount("#app", view)
  Console.print(html.render_to_string(view))
}

test "JSX component calls match props by name, default Option props to .None, and pass children" {
  let view = <card title="Stats">
    <badge count={7} label="Stars" />
    <badge label="Forks" count={2} tone={.Some("info")} />
  </card>
  let rendered = html.render_to_string(view)
  assert string.contains(rendered, "<h2>Stats</h2>")
  assert string.contains(rendered, "<span class=\"badge\">Stars: 7</span>")
  assert string.contains(rendered, "<span class=\"badge badge-info\">Forks: 2</span>")
}

test "URL and URLSearchParams parse and transform browser URLs immutably" {
  let assert .Some(u) = URL.parse("https://oxide.build:8443/guide/jsx?mode=ssr#examples")
  assert u.protocol == "https:"
  assert u.hostname == "oxide.build"
  assert u.port == "8443"
  assert u.host == "oxide.build:8443"
  assert u.origin == "https://oxide.build:8443"
  assert u.pathname == "/guide/jsx"
  assert u.hash == "#examples"
  assert URL.search_param(u, "mode") == .Some("ssr")
  assert URL.search_param(u, "missing") == .None
  let u2 = u |> URL.with_pathname("/api/v1") |> URL.with_search_param("page", "2")
  assert u.pathname == "/guide/jsx"
  assert u2.pathname == "/api/v1"
  assert URL.search_param(u2, "page") == .Some("2")
}

test "location and local_storage browser capabilities enforce needs and work with FakeLocation/FakeStorage" {
  let html_str = provide { Location: FakeLocation.at("https://oxide.build/dashboard?user=ada"), Storage: FakeStorage } {
    local_storage.set("theme", "solarized")
    assert location.hostname() == "oxide.build"
    assert location.search_param("user") == .Some("ada")
    html.render_to_string(app_view())
  }
  assert string.contains(html_str, "Oxide Frontend (solarized)")
  assert string.contains(html_str, "https://oxide.build/dashboard?lang=ox")
}
