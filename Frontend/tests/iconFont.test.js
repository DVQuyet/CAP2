import test from "node:test";
import assert from "node:assert/strict";
import { iconsInText, knownIcons, linkedIcons, scanIcons, unknownSymbols } from "../dev/icon-font.mjs";
import { fullIconFontUrl, missingIcons } from "../src/app/iconFont.js";

const HREF = "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@300..700,0..1&icon_names=add,bolt,close&display=block";

test("index.html tải đủ mọi biểu tượng dùng trong mã (lệch thì chạy: node dev/icon-font.mjs --update)", () => {
  const { icons, unknown } = scanIcons();
  const linked = new Set(linkedIcons());
  assert.deepEqual(icons.filter((name) => !linked.has(name)), [], "biểu tượng thiếu sẽ hiện chữ thô trên giao diện");
  assert.deepEqual(unknown, [], "tên biểu tượng không có trong font");
  assert.ok(icons.length > 100);
});

test("danh sách icon_names xếp theo chữ cái, không trùng", () => {
  const linked = linkedIcons();
  assert.deepEqual(linked, [...new Set(linked)].sort());
});

test("quét được biểu tượng viết thẳng, qua prop, qua bảng và qua biểu thức chọn", () => {
  const known = knownIcons();
  const text = `<span className="material-symbols-outlined">
      waving_hand
    </span><Button icon="add" /> { icon: "groups" } {open ? "close" : 'menu'} ["x", \`bolt\`] <i>Lưu</i> "khong_co_icon"`;
  assert.deepEqual([...iconsInText(text, known)].sort(), ["add", "bolt", "close", "groups", "menu", "waving_hand"]);
  assert.deepEqual(unknownSymbols('<span className="material-symbols-outlined">waving_hnad</span>', known), ["waving_hnad"]);
});

test("nội dung trang giới thiệu có biểu tượng ngoài danh sách thì cần font đầy đủ", () => {
  const content = (icon, key = "features") => ({ sections: { [key]: { items: [{ icon }, { icon: "" }] } } });
  assert.deepEqual(missingIcons(content("bolt"), HREF), []);
  assert.deepEqual(missingIcons(content("rocket_launch"), HREF), ["rocket_launch"]);
  assert.deepEqual(missingIcons(content("facebook", "footer_social"), HREF), []);
  assert.deepEqual(missingIcons(null, HREF), []);
  assert.equal(fullIconFontUrl(HREF), "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@300..700,0..1&display=block");
});
