// Minimal StyleX / coatx / browser bridge for `docs_app.oxi`.
import * as stylex from "@stylexjs/stylex";
import { button } from "coatx/button";
import { input } from "coatx/input";
import { navigationMenu, navigationMenuLink } from "coatx/navigation-menu";
import { theme, themeVars } from "coatx/themes.stylex";
import { docsUi } from "./docs.stylex";
import { ui } from "./styles.stylex";
import { getCoatxOverrides, oxideDarkSyntax, oxideLightSyntax } from "./theme.stylex";

const sx = (...s) => stylex.props(...s).className ?? "";
const cx = (...parts) => parts.filter(Boolean).join(" ");

const CLS = {
  topbar: () => sx(docsUi.topbar),
  nav_group: () => sx(docsUi.navGroup),
  brand: () => sx(docsUi.brand),
  wordmark: () => sx(docsUi.wordmark),
  nav_root: () => cx(sx(ui.hideMobile), navigationMenu()),
  nav_idle: () => cx(navigationMenuLink({ active: false }), sx(ui.navMenuLink)),
  nav_active: () => cx(navigationMenuLink({ active: true }), sx(ui.navMenuLink, ui.navMenuLinkActive)),
  body: () => sx(docsUi.body),
  sidebar: () => sx(docsUi.sidebar),
  search: () => input(),
  toc_list: () => sx(docsUi.tocList),
  toc_link: () => sx(docsUi.tocLink),
  toc_active: () => sx(docsUi.tocLink, docsUi.tocLinkActive),
  main: () => sx(docsUi.main),
  article: () => sx(docsUi.article),
  h1: () => sx(docsUi.h1),
  h2: () => sx(docsUi.h2),
  h3: () => sx(docsUi.h3),
  h4: () => sx(docsUi.h4),
  p: () => sx(docsUi.p),
  ul: () => sx(docsUi.ul),
  li: () => sx(docsUi.li),
  inline_code: () => sx(docsUi.inlineCode),
  link: () => sx(docsUi.link),
  blockquote: () => sx(docsUi.blockquote),
  hr: () => sx(docsUi.hr),
  code_wrap: () => sx(docsUi.codeWrap),
  code_head: () => sx(docsUi.codeHead),
  code_actions: () => sx(docsUi.codeActions),
  pre: () => sx(docsUi.pre),
  table_wrap: () => sx(docsUi.tableWrap),
  table: () => sx(docsUi.table),
  th: () => sx(docsUi.th),
  td: () => sx(docsUi.td),
  btn_xs: () => button({ variant: "ghost", size: "xs" }),
  tok_kw: () => sx(ui.tokKw),
  tok_ty: () => sx(ui.tokTy),
  tok_var: () => sx(ui.tokVar),
  tok_fn: () => sx(ui.tokFn),
  tok_str: () => sx(ui.tokStr),
  tok_interp: () => sx(ui.tokInterp),
  tok_num: () => sx(ui.tokNum),
  tok_bool: () => sx(ui.tokBool),
  tok_cmt: () => sx(ui.tokCmt),
  tok_op: () => sx(ui.tokOp),
};

export function cls(name) { return CLS[name]?.() ?? ""; }
export function tok_cls(kind) { return CLS[`tok_${kind}`]?.() ?? ""; }
export function app_class(mode) {
  return cx(theme(mode), stylex.props(docsUi.shell, mode === "dark" ? oxideDarkSyntax : oxideLightSyntax).className);
}
export function app_style(mode) {
  const vars = themeVars(getCoatxOverrides(mode));
  return vars ? Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";") : "";
}
export function system_theme() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
}
export function watch_system_theme(onChange) {
  window.matchMedia?.("(prefers-color-scheme: dark)")?.addEventListener?.("change", (ev) => {
    onChange(ev.matches ? "dark" : "light");
  });
  return null;
}
export function copy_text(text, onDone, onReset) {
  navigator.clipboard?.writeText?.(String(text)).then(() => { onDone(); setTimeout(() => onReset?.(), 1000); }).catch(() => {});
  return null;
}
export function try_in_playground(code) {
  try { localStorage.setItem("oxide.playground.prefill", String(code)); } catch { /* ignore */ }
  window.location.href = "../";
  return null;
}
export function bind_scroll_spy(onActive) {
  const mainEl = document.getElementById("docs-main");
  if (!mainEl) return null;
  let lastActive = "";
  const update = () => {
    const sections = Array.from(mainEl.querySelectorAll("h2[id]"));
    const top = mainEl.scrollTop + 120;
    let activeId = sections[0]?.id ?? "";
    for (const s of sections) {
      if (s.offsetTop <= top) activeId = s.id;
    }
    if (activeId !== lastActive) {
      lastActive = activeId;
      onActive(activeId);
    }
  };
  mainEl.addEventListener("scroll", update, { passive: true });
  setTimeout(update, 0);
  return null;
}
