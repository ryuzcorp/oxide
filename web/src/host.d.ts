export function set_code_ref(code: string): void;
export function logo_svg(): string;
export function chevron_svg(): string;
export function theme_icon_svg(mode: string): string;
export function app_class(mode: string): string;
export function app_style(mode: string): string;
export function cls(name: string): string;
export function example_count(): number;
export function example_id(i: number): string;
export function example_label(i: number): string;
export function example_code(id: string): string;
export function default_code(): string;
export function examples_options_html(selectedId: string): string;
export function render_gutter_html(code: string, diagJson: string): string;
export function render_oxide_html(code: string): string;
export function render_js_html(js: string): string;
export function render_diag_list_html(diagJson: string): string;
export function bind_diag_jumps(): void;
export function jump_to_line_col(line: number, col: number): void;
export function sync_scroll(): void;
export function handle_editor_key(
  ev: any,
  onRun: () => void,
  onFormat: () => void,
  onCodeChange: (code: string) => void,
): void;
export function boot_runtime(
  initialTheme: string,
  onWasmReady: (label: string) => void,
  onWasmErr: (err: string) => void,
  onSession: (meta: string) => void,
): void;
export function repl_cmd(cmd: string): void;
export function repl_set_theme(mode: string): void;
export function exec_run(code: string): string;
export function exec_check(code: string): string;
export function exec_test(code: string): string;
export function exec_fmt(code: string): string;
export function exec_build_js(code: string): string;
export function json_str(json: string, key: string, fallback: string): string;
export function json_num(json: string, key: string): number;
export function json_bool(json: string, key: string): boolean;
export function copy_active(tab: string, onDone: () => void, onReset: () => void): void;
export function start_drag_v(ev: any): void;
export function start_drag_h(ev: any): void;
export function after_render(): void;
export function editor_flex_style(): string;
export function upper_flex_style(): string;
