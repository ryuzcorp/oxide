import helloSrc from "../../examples/hello.oxi?raw";
import portsSrc from "../../examples/ports.oxi?raw";
import counterSrc from "../../examples/counter.oxi?raw";
import frontendSrc from "../../examples/frontend.oxi?raw";
import effectStdlibSrc from "../../examples/effect_stdlib.oxi?raw";

export interface ExampleItem {
  id: string;
  label: string;
  description: string;
  code: string;
}

export const EXAMPLES: ExampleItem[] = [
  {
    id: "hello",
    label: "hello.oxi",
    description: "Sum types, exhaustive case, guards, Console effect, 100k tail recursion",
    code: helloSrc,
  },
  {
    id: "ports",
    label: "ports.oxi",
    description: "Refined types (where/.check), fails/try/?, provide mocks, effect polymorphism",
    code: portsSrc,
  },
  {
    id: "counter",
    label: "counter.oxi",
    description: "Renderer-less Elm-style UI with JSX, SSR HTML, and JSON scene trees",
    code: counterSrc,
  },
  {
    id: "frontend",
    label: "frontend.oxi",
    description: "Typed JSX components, immutable URL API, FakeLocation & FakeStorage",
    code: frontendSrc,
  },
  {
    id: "effect_stdlib",
    label: "effect_stdlib.oxi",
    description: "Redacted, Duration, Schedule, Retry, Resource, Config, Schema",
    code: effectStdlibSrc,
  },
];
