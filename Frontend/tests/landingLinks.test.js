import test from "node:test";
import assert from "node:assert/strict";
import { withLinks } from "../src/features/public/landing/landingLinks.js";

const defaults = [{ link_url: "/register" }, { link_url: "/clan-register" }];

test("withLinks: giữ link admin nhập, trống thì lấy link mặc định cùng vị trí", () => {
  const items = [{ link_label: "A", link_url: "" }, { link_label: "B", link_url: "https://a.test/x" }];
  assert.deepEqual(withLinks(items, defaults).map((item) => item.link_url), ["/register", "https://a.test/x"]);
});

test("withLinks: không có đích hoặc link không an toàn thì bỏ nút", () => {
  const items = [{ link_url: "/a" }, { link_url: "javascript:alert(1)" }, { link_url: "" }];
  assert.deepEqual(withLinks(items, defaults).map((item) => item.link_url), ["/a", "/clan-register"]);
  assert.deepEqual(withLinks([{ link_url: "" }]), []);
});
