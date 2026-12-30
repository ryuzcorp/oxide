// Effect-inspired standard modules in Oxide:
// - `redacted` (Redacted(a) secret safety)
// - `duration` (unit-safe Duration)
// - `schedule` + `retry` (declarative retries with Clock / FakeClock.step)
// - `resource` (deterministic Scope / acquire-release / ensuring cleanup)
// - `config` (typed Env configuration loading)
// - `schema` (runtime JsonValue decoding and validation)
pub fn load_secret_summary() -> String
  needs { Env }
  fails { ParseError }
{
  let api_key = config.redacted("API_KEY")?
  let retries = config.int_or("RETRIES", 3)
  let debug = config.bool("DEBUG")?
  let raw_preview = "key=${api_key}, retries=${retries}, debug=${debug}"
  let len = string.len(redacted.value(api_key))
  "${raw_preview}, len=${len}"
}

pub fn decode_scores(raw: String) -> List(Int)
  fails { ParseError }
{
  schema.decode(raw, fn(root: JsonValue) -> List(Int) fails { ParseError } {
    let items = schema.field(root, "scores")?
    schema.list(items, fn(x: JsonValue) -> Int fails { ParseError } {
      schema.int_in_range(x, 0, 100)?
    })?
  })?
}

pub fn main() -> Nil
  needs { Console }
{
  let secret_out = provide { Env: FakeEnv.from_map(map.new() |> map.insert("API_KEY", "sk-super-secret") |> map.insert("DEBUG", "yes")) } {
    case try load_secret_summary() {
      .Ok(s) -> s
      .Err(.ParseError(e)) -> e
    }
  }
  Console.print(secret_out)
  let policy = duration.millis(100) |> schedule.exponential |> schedule.max_attempts(4) |> schedule.max_delay(duration.millis(300))
  let delays = policy |> schedule.delays |> list.map(duration.format) |> string.join(", ")
  Console.print("delays=${delays}")
  let res = provide { Clock: FakeClock.step(1000, 50) } {
    retry.with_fallback(policy, fn() -> String fails { ParseError } {
      fail .ParseError("transient")
    }, "fallback-ok")
  }
  Console.print("retry=${res}")
  let cleanup_res = try resource.use(fn() -> String {
    "handle-1"
  }, fn(h: String) -> Nil needs { Console } {
    Console.print("released=${h}")
  }, fn(h: String) -> String fails { ParseError } {
    let _ = h
    fail .ParseError("boom")
  })
  let _ = cleanup_res
  let scores = case try decode_scores("{\"scores\":[10,85,100]}") {
    .Ok(xs) -> xs |> list.map(int.to_string) |> string.join(",")
    .Err(.ParseError(e)) -> e
  }
  Console.print("scores=${scores}")
}

test "redacted values never leak into interpolation" {
  let token = redacted.make("top-secret-123")
  assert "${token}" == "<redacted>"
  assert redacted.value(token) == "top-secret-123"
  let mapped = redacted.map(token, string.to_upper)
  assert "${mapped}" == "<redacted>"
  assert redacted.value(mapped) == "TOP-SECRET-123"
}

test "duration arithmetic and formatting" {
  let total = duration.add(duration.minutes(2), duration.seconds(30))
  assert duration.to_millis(total) == 150_000
  assert duration.format(total) == "2m 30s"
  assert duration.format(duration.millis(250)) == "250ms"
}

test "schedule delays and deterministic retry with FakeClock.step" {
  let s = duration.millis(100) |> schedule.exponential |> schedule.max_attempts(4) |> schedule.max_delay(duration.millis(250))
  let ds = s |> schedule.delays |> list.map(duration.to_millis)
  assert ds == [100, 200, 250]
  let out = provide { Clock: FakeClock.step(0, 10) } {
    retry.with_fallback(s, fn() -> Int fails { ParseError } {
      fail .ParseError("fail")
    }, 42)
  }
  assert out == 42
}

test "resource.use always runs release even on failure" {
  let out = provide { Console: BufferConsole } {
    let r = try resource.use(fn() -> String {
      "conn"
    }, fn(c: String) -> Nil needs { Console } {
      Console.print("closed:${c}")
    }, fn(_c: String) -> Int fails { ParseError } {
      fail .ParseError("query failed")
    })
    let assert .Err(.ParseError(_)) = r
    "ok"
  }
  assert out == "ok"
}

test "config validates typed Env vars and reports missing keys" {
  provide { Env: FakeEnv.from_map(map.new() |> map.insert("PORT", "8080") |> map.insert("DEBUG", "true") |> map.insert("API_KEY", "secret")) } {
    assert config.int("PORT")? == 8080
    assert config.bool("DEBUG")? == True
    assert "${config.redacted("API_KEY")?}" == "<redacted>"
    assert config.all_missing(["PORT", "HOST"]) == ["HOST"]
  }
}

test "schema decodes and validates JsonValue" {
  let xs = decode_scores("{\"scores\":[1,50,99]}")?
  assert xs == [1, 50, 99]
  let bad = try decode_scores("{\"scores\":[150]}")
  let assert .Err(.ParseError(_)) = bad
}
