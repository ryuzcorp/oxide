import "./base.css";
import { main } from "./app.js";

// Enable StyleX live CSS hot-reload in dev mode.
if (import.meta.env.DEV) {
  // @ts-expect-error virtual module provided by @stylexjs/unplugin
  import("virtual:stylex:runtime");
}

main();
