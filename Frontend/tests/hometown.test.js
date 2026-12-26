import test from "node:test";
import assert from "node:assert/strict";
import { PROVINCES } from "../src/shared/data/vnProvinces.js";
import { hometownSuggestions, mergedProvinceNote, provinceOf } from "../src/shared/utils/hometown.js";

const values = (text) => hometownSuggestions(text).map((item) => item.value);

test("danh sách có 34 đơn vị hiện nay và 63 tên trước sáp nhập, không trùng", () => {
  assert.equal(PROVINCES.length, 34);
  assert.equal(PROVINCES.filter((province) => province.city).length, 6);
  const names = PROVINCES.flatMap((province) => [province.name, ...province.mergedFrom]);
  assert.equal(names.length, 63);
  assert.equal(new Set(names).size, 63);
});

test("gợi ý tên tỉnh cho phần đang gõ sau dấu phẩy cuối, giữ nguyên phần xã huyện", () => {
  assert.deepEqual(values("Điện Bàn, Quảng N").slice(0, 3), ["Điện Bàn, Quảng Ninh", "Điện Bàn, Quảng Ngãi", "Điện Bàn, Quảng Nam"]);
  assert.deepEqual(values("thanh"), ["Thanh Hóa"]);
  assert.ok(values("xã A,huyện B, da").includes("xã A,huyện B, Đà Nẵng"));
  assert.ok(values("vung").includes("Bà Rịa - Vũng Tàu"), "khớp đầu từ bên trong tên");
  assert.ok(values("tỉnh hà").includes("Hà Tĩnh"));
});

test("không gợi ý khi chưa gõ gì hoặc đã gõ xong đúng tên", () => {
  assert.deepEqual(values(""), []);
  assert.deepEqual(values("Hoằng Hóa, "), []);
  assert.ok(!values("Thanh Hóa").includes("Thanh Hóa"));
  assert.ok(values("Quảng Nam").length === 0);
  assert.ok(!values("Hà Nam").includes("Hà Nam"));
  assert.deepEqual(values("Quang Nam"), ["Quảng Nam"], "gõ không dấu thì gợi ý tên có dấu");
});

test("quê ghi theo tỉnh đã sáp nhập thì có ghi chú đơn vị hiện nay", () => {
  assert.deepEqual(mergedProvinceNote("Điện Bàn, Quảng Nam"), { name: "Quảng Nam", unit: "Thành phố Đà Nẵng", year: 2025, renamed: false });
  assert.equal(mergedProvinceNote("tỉnh Hà Giang").unit, "Tỉnh Tuyên Quang");
  assert.equal(mergedProvinceNote("Bà Rịa-Vũng Tàu").unit, "Thành phố Hồ Chí Minh");
  assert.deepEqual(mergedProvinceNote("Ứng Hòa, Hà Tây"), { name: "Hà Tây", unit: "Thành phố Hà Nội", year: 2008, renamed: false });
  assert.equal(mergedProvinceNote("Thừa Thiên Huế").renamed, true);
});

test("tên còn là đơn vị cấp tỉnh, tên gõ không dấu hoặc chữ khác thì không ghi chú", () => {
  for (const text of ["Thanh Hóa", "Đà Nẵng", "", "Quang Nam", "Quảng Nam, Điện Bàn", "làng Bình Dương cũ"]) {
    assert.equal(mergedProvinceNote(text), null, text);
  }
});

test("nhận ra tỉnh dù viết tắt hoặc khác cách bỏ dấu, không đoán khi chữ không phải tên tỉnh", () => {
  const names = { "TP.HCM": "Hồ Chí Minh", "TPHCM": "Hồ Chí Minh", "TP.Đà Nẵng": "Đà Nẵng", "Hoà Bình": "Hòa Bình", "Hoằng Hoá, tỉnh Thanh Hoá": "Thanh Hóa", "Đắc Lắc": "Đắk Lắk", "Thừa Thiên - Huế": "Thừa Thiên Huế" };
  for (const [text, name] of Object.entries(names)) assert.equal(provinceOf(text)?.name, name, text);
  assert.equal(provinceOf("Quảng Nam".normalize("NFD"))?.name, "Quảng Nam");
  for (const text of ["", null, "Điện Bàn", "Quang Nam", "Quảng Nam - Đà Nẵng"]) assert.equal(provinceOf(text), null, String(text));
});
