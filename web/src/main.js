import "./base.css";
import { main } from "./app.js";

if (import.meta.env.DEV) {
  import("virtual:stylex:runtime");
}

main();
