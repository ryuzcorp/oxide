export function cls(name: string): string;
export function tok_cls(kind: string): string;
export function app_class(mode: string): string;
export function app_style(mode: string): string;
export function set_code_ref(code: string): void;
export function editor_flex_style(): string;
export function upper_flex_style(): string;
export function example_count(): number;
export function example_id(i: number): string;
export function example_label(i: number): string;
export function example_desc(i: number): string;
export function example_code(id: string): string;
export function default_code(): string;
export function wasm_run(code: string): string;
export function wasm_check(code: string): string;
export function wasm_test(code: string): string;
export function wasm_fmt(code: string): string;
export function wasm_build_js(code: string): string;
export function boot_runtime(
  initialTheme: string,
  onWasmReady: (label: string) => void,
  onWasmErr: (err: string) => void,
  onSession: (meta: string) => void,
): void;
export function repl_cmd(cmd: string): void;
export function repl_set_theme(mode: string): void;
export function sel_start(): number;
export function sel_end(): number;
export function set_editor_value_sel(val: string, start: number, end: number): void;
export function jump_to_line_col(line: number, col: number): void;
export function sync_scroll(): void;
export function copy_text(text: string, onDone: () => void, onReset: () => void): void;
export function start_drag_v(ev: any): void;
export function start_drag_h(ev: any): void;
export function reset_split_v(): void;
export function reset_split_h(): void;
