import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

// Kiểm kỷ luật của bộ ui-*: không hex, class tiền tố ui-, file ≤ 400 dòng, mỗi file CSS được index.css nạp.
const dir = new URL("../src/styles/ui/", import.meta.url);
const files = readdirSync(dir).filter((name) => name.endsWith(".css"));
const read = (name) => readFileSync(new URL(name, dir), "utf8");

test("CSS ui-* không chứa mã hex và không dùng thẳng --color-*", () => {
  for (const name of files) {
    const css = read(name).replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, `${name} có mã hex`);
    assert.doesNotMatch(css, /var\(--color-/, `${name} dùng thẳng --color-*; dùng lớp ngữ nghĩa K1`);
  }
});

test("mọi file CSS ui-* ≤ 400 dòng", () => {
  for (const name of files) assert.ok(read(name).split("\n").length <= 400, `${name} dài quá 400 dòng`);
});

test("mọi class trong CSS ui-* có tiền tố ui-", () => {
  for (const name of files) {
    const css = read(name).replace(/\/\*[\s\S]*?\*\//g, "").replace(/@import[^;]*;/g, "").replace(/\{[^{}]*\}/g, "{}");
    const classes = [...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((match) => match[1]);
    for (const cls of classes) {
      if (cls === "material-symbols-outlined") continue;
      assert.ok(cls.startsWith("ui-"), `${name}: class .${cls} thiếu tiền tố ui-`);
    }
  }
});

test("index.css nạp mọi file CSS ui-*", () => {
  const index = read("index.css");
  for (const name of files.filter((file) => file !== "index.css")) {
    assert.ok(index.includes(`"./${name}"`), `index.css chưa nạp ${name}`);
  }
});

test("chuyển động đi qua --ui-motion và có nhánh giảm chuyển động", () => {
  for (const name of ["button.css", "chip.css", "input.css", "tabs.css", "toast.css", "tooltip.css"]) {
    const css = read(name);
    assert.match(css, /var\(--ui-motion\)/, `${name} không dùng --ui-motion`);
  }
  assert.match(read("button.css"), /prefers-reduced-motion/);
  assert.match(read("toast.css"), /prefers-reduced-motion/);
});

test("ô nhập chữ 16px và vùng chạm dùng --ui-hit", () => {
  assert.match(read("input.css"), /font-size: 16px/);
  assert.match(read("button.css"), /var\(--ui-hit\)/);
  assert.match(read("chip.css"), /var\(--ui-hit\)/);
});
