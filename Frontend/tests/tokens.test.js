// K1: lớp biến ngữ nghĩa trong styles/tokens.css và biến --ui-* của bộ điều khiển phải có giá trị,
// chỉ trỏ tới biến đã khai báo, và không chứa mã hex (mã hex chỉ ở phần --color-* của tokens.css).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

// Khai báo --tên: giá trị; trong khối :root đầu tiên của file (bỏ chú thích).
function rootDeclarations(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const block = clean.match(/:root\s*\{([\s\S]*?)\}/);
  const map = new Map();
  for (const match of (block ? block[1] : "").matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    map.set(match[1], match[2].trim());
  }
  return map;
}

const tokens = rootDeclarations(read("../src/styles/tokens.css"));
test("thứ tự các lớp từ nội dung đến toast, kể cả chat toàn màn hình và xác nhận lồng nhau", () => {
  const layers = [
    "sticky", "fab", "chat", "topbar", "popover", "chat-fullscreen", "drawer-backdrop",
    "drawer", "tree-fullscreen", "overlay", "sheet", "modal", "confirm", "toast",
  ];
  let previous = 0;
  for (const layer of layers) {
    const value = Number(tokens.get(`--z-${layer}`));
    assert.ok(Number.isInteger(value) && value > previous, `--z-${layer} phải lớn hơn ${previous}`);
    previous = value;
  }
});

const uiVars = rootDeclarations(read("../src/styles/ui/base.css"));
const declared = new Set([...tokens.keys(), ...uiVars.keys()]);
const references = (value) => [...value.matchAll(/var\((--[\w-]+)/g)].map((match) => match[1]);

const SEMANTIC = [
  "--surface", "--surface-raised", "--surface-sunken", "--surface-hover",
  "--text", "--text-muted", "--border", "--border-strong",
  "--accent", "--accent-hover", "--accent-press", "--accent-ink", "--gold", "--gold-hover", "--overlay",
  "--chrome-bg", "--chrome-bg-deep", "--chrome-text", "--chrome-muted", "--chrome-border",
  "--chrome-card", "--chrome-hover", "--chrome-active-bg", "--chrome-active-text", "--chrome-focus",
  ...["info", "success", "warning", "danger"].flatMap((tone) => [`--${tone}-bg`, `--${tone}-border`, `--${tone}-text`]),
  "--font-display", "--font-ui",
  "--ui-h-sm", "--ui-h-md", "--ui-h-lg", "--ui-radius", "--ui-ring", "--ui-motion",
];

test("mọi biến ngữ nghĩa K1 được khai báo trong tokens.css và có giá trị", () => {
  for (const name of SEMANTIC) {
    assert.ok(tokens.has(name), `thiếu ${name}`);
    assert.ok(tokens.get(name).length > 0, `${name} rỗng`);
  }
});

test("biến ngữ nghĩa không chứa mã hex và chỉ trỏ tới biến đã khai báo", () => {
  for (const name of SEMANTIC) {
    const value = tokens.get(name);
    assert.doesNotMatch(value, /#[0-9a-f]{3,8}\b/i, `${name} chứa mã hex: ${value}`);
    for (const ref of references(value)) assert.ok(tokens.has(ref), `${name} trỏ tới ${ref} chưa khai báo`);
  }
});

test("cỡ nút theo K0: 36/42/48px", () => {
  assert.equal(tokens.get("--ui-h-sm"), "36px");
  assert.equal(tokens.get("--ui-h-md"), "42px");
  assert.equal(tokens.get("--ui-h-lg"), "48px");
});

test("biến --ui-* trong styles/ui/base.css chỉ trỏ tới biến đã khai báo, không hex, không dùng thẳng --color-*", () => {
  assert.ok(uiVars.size > 10);
  for (const [name, value] of uiVars) {
    assert.doesNotMatch(value, /#[0-9a-f]{3,8}\b/i, `${name} chứa mã hex`);
    for (const ref of references(value)) {
      assert.ok(declared.has(ref), `${name} trỏ tới ${ref} chưa khai báo`);
      assert.ok(!ref.startsWith("--color-"), `${name} dùng thẳng ${ref}; trỏ vào lớp ngữ nghĩa`);
    }
  }
});

test("mã hex trong tokens.css chỉ nằm ở biến --color-*", () => {
  for (const [name, value] of tokens) {
    if (/#[0-9a-f]{3,8}\b/i.test(value)) assert.ok(name.startsWith("--color-"), `${name} có mã hex`);
  }
});
