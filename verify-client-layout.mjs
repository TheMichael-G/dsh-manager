#!/usr/bin/env node
// Regression guard for the panel layout contract in client.js.
//
// Every rule checked here comes from a bug that was invisible in code review and
// only showed up in the running panel:
//
//   1. `position:absolute` on `.smm-root` -- the nearest positioned ancestor is
//      the host's full-width frame, so the panel painted an opaque rectangle
//      over the sidebar.
//   2. A second, nested `overflow:auto` element inside the panel -- a
//      non-scrollable scroll container still participates in scroll chaining,
//      and with `overscroll-behavior:contain` it swallows the wheel over
//      everything it covers. The list then only scrolled when the pointer was
//      outside the list.
//   3. A width cap on the scroll container rather than on the column inside it
//      -- the scrollbar floats in the middle of the panel instead of sitting on
//      the panel edge.
//
// Run: node verify-client-layout.mjs

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(here, "client.js"), "utf8");

let checks = 0;
let failures = 0;
function check(name, ok, detail) {
  checks += 1;
  if (ok) {
    console.log("  ok   " + name);
    return;
  }
  failures += 1;
  console.log("  FAIL " + name + (detail ? " -- " + detail : ""));
}

// ── extract the stylesheet ───────────────────────────────────────────────────
const start = source.indexOf("var CSS = [");
const end = start === -1 ? -1 : source.indexOf("].join(", start);
check("CSS array located in client.js", start !== -1 && end > start);

const block = start === -1 ? "" : source.slice(start, end);
const rules = [...block.matchAll(/^\s*"((?:[^"\\]|\\.)*)",?\s*$/gm)].map((m) => m[1]);
// Guard against a vacuous pass if the extraction regex ever stops matching.
check("CSS array parsed", rules.length > 30, "parsed " + rules.length + " rules");
const css = rules.join("\n");

function ruleFor(selector) {
  return rules.find((r) => r.startsWith(selector + "{")) || null;
}
function bodyOf(selector) {
  const rule = ruleFor(selector);
  if (rule === null) return null;
  return rule.slice(selector.length + 1, rule.lastIndexOf("}"));
}
function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}

// ── 1. the panel fills its slot in normal flow ───────────────────────────────
const root = bodyOf(".smm-root");
check(".smm-root exists", root !== null);
if (root !== null) {
  check(".smm-root is height:100%", /(^|;)height:100%/.test(root), root);
  check(".smm-root is not positioned", !/position:(absolute|fixed)/.test(root), root);
  check(".smm-root clips at the panel edge", /overflow:hidden/.test(root), root);
}
// Absolute positioning is only safe against a `position:relative` ancestor that
// lives inside the panel. Everything else resolves against the host's
// full-width frame and escapes the slot. The allow-list names the exact
// selectors permitted to be absolute; the anchors they depend on must all
// declare `position:relative`.
const ABSOLUTE_ALLOWED = [".smm-switch span", ".smm-menu"];
const ABSOLUTE_ANCHORS = [".smm-switch", ".smm-picker"];
const absolutelRules = rules.filter((r) => /position:absolute/.test(r));
const strayAbsolute = absolutelRules.filter((r) => !ABSOLUTE_ALLOWED.some((sel) => r.startsWith(sel + "{")));
check(
  "every absolutely positioned element is on the allow-list",
  strayAbsolute.length === 0,
  strayAbsolute.join(" | ") || undefined,
);
for (const anchor of ABSOLUTE_ANCHORS) {
  const anchorRule = bodyOf(anchor);
  check(anchor + " is a position:relative anchor", anchorRule !== null && /position:relative/.test(anchorRule));
}

// ── 2. exactly one scroll container, and it is the outer one ─────────────────
const scroller = bodyOf(".smm-scroll");
check(".smm-scroll exists", scroller !== null);
check(
  "exactly one rule declares overflow-y:auto",
  countOccurrences(css, "overflow-y:auto") === 1,
  "found " + countOccurrences(css, "overflow-y:auto") + " (a nested scroller eats the wheel)",
);
check("no shorthand overflow:auto", countOccurrences(css, "overflow:auto") === 0);
if (scroller !== null) {
  check(".smm-scroll is the overflow-y:auto rule", ruleFor(".smm-scroll").includes("overflow-y:auto"));
  check(".smm-scroll shrinks in flex", /flex:1 1 auto/.test(scroller), scroller);
  check(".smm-scroll can shrink below content", /min-height:0/.test(scroller), scroller);
  check(".smm-scroll reserves a stable gutter", /scrollbar-gutter:stable/.test(scroller), scroller);
  check(".smm-scroll has no width cap", !/max-width/.test(scroller), scroller);
}
check(
  "overscroll-behavior:contain appears only on the scroller",
  countOccurrences(css, "overscroll-behavior:contain") === 1 &&
    ruleFor(".smm-scroll").includes("overscroll-behavior:contain"),
  "contain on an intermediate element blocks wheel chaining",
);

// ── 3. the width cap lives on the column, not on the scroller ────────────────
const col = bodyOf(".smm-col");
check(".smm-col exists", col !== null);
if (col !== null) {
  check(".smm-col carries the max-width", /max-width/.test(col), String(col));
}

// ── 4. the header is fixed and the toolbar sticks ────────────────────────────
const toolbar = bodyOf(".smm-toolbar");
check(".smm-toolbar exists", toolbar !== null);
if (toolbar !== null) {
  check(".smm-toolbar is sticky at the top", /position:sticky/.test(toolbar) && /top:0/.test(toolbar), toolbar);
  check(".smm-toolbar is opaque", /background:var\(--dsw-alias-bg-base\)/.test(toolbar), toolbar);
}
const tabpanel = bodyOf(".smm-tabpanel");
check(".smm-tabpanel exists", tabpanel !== null);
if (tabpanel !== null) {
  check(".smm-tabpanel is not a scroll container", !/overflow/.test(tabpanel), String(tabpanel));
}

// ── 5. the list must not become a scroll-chain node ──────────────────────────
const list = bodyOf(".smm-list");
check(".smm-list exists", list !== null);
if (list !== null) {
  check(".smm-list does not use overflow:hidden", !/overflow/.test(list), "overflow:hidden here reintroduces the wheel trap");
}
check("end rows carry the corner radii", ruleFor(".smm-row:first-child") !== null && ruleFor(".smm-row:last-child") !== null);

// ── 6. exactly one scroller in the component tree ────────────────────────────
check(
  "exactly one component renders .smm-scroll",
  countOccurrences(source, '"smm-scroll"') === 1,
  "found " + countOccurrences(source, '"smm-scroll"') + " (tabs must render .smm-tabpanel instead)",
);
check("exactly one component renders .smm-topbar", countOccurrences(source, '"smm-topbar"') === 1);
check(
  "the retired .smm-inner class is gone",
  countOccurrences(source, '"smm-inner"') === 0,
  ".smm-inner was the nested scroller",
);

// ── 7. long lists stay scannable ─────────────────────────────────────────────
check("dense-list threshold is defined", /var COMPACT_AT = \d+/.test(source));
check("dense rows exist", ruleFor(".smm-list-compact .smm-row") !== null);
check("dense rows clamp the description", ruleFor(".smm-list-compact .smm-desc") !== null);

// ── 8. popups we open are ours to paint ──────────────────────────────────────
// A native <select> popup is a browser window: it ignores the page background, so
// light option text lands on a light popup and the choices vanish. Verified live
// -- the popup could not even be screenshotted, so owning it is the only way to
// both theme and test it.
check(
  "no native <select> element is rendered",
  !/h\(\s*"select"/.test(source),
  "a native popup cannot be themed or verified",
);
// The menu is only positioned correctly because the element that renders it is
// the same one carrying `.smm-picker`; that is a DOM fact, not a CSS one.
const pickerSource = source.slice(source.indexOf("function Picker"), source.indexOf("function Panel"));
check(
  "the picker renders its own menu inside the relative anchor",
  pickerSource.includes('"smm-picker"') && pickerSource.includes('"smm-menu"'),
  "menu must be a child of the .smm-picker element",
);
const menuRule = bodyOf(".smm-menu");
check(".smm-menu exists", menuRule !== null);
if (menuRule !== null) {
  check(".smm-menu is absolutely positioned", /position:absolute/.test(menuRule), String(menuRule));
  check(".smm-menu paints over the panel", /z-index:\d+/.test(menuRule), String(menuRule));
  check(".smm-menu has an opaque background", /background:var\(--dsw-alias-bg-layer-2\)/.test(menuRule), String(menuRule));
}
const itemRule = bodyOf(".smm-menu-item");
check(".smm-menu-item sets its own colour", itemRule !== null && /(^|;)color:/.test(itemRule), String(itemRule || ""));

// ── report ───────────────────────────────────────────────────────────────────
console.log("");
if (failures > 0) {
  console.log(failures + " of " + checks + " layout checks failed.");
  process.exit(1);
}
console.log("All " + checks + " panel layout checks passed.");
