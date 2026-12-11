import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_CANVAS_PIXELS,
  MAX_CANVAS_SIDE,
  computeContentBounds,
  decideRasterScale,
  exportFileName,
  exportSlug,
  normalizeExportScale,
  widenBoundsToFit,
} from "../src/features/tree/utils/tree-editor/treeExportMath.js";
import { initialOf, wrapText } from "../src/features/tree/utils/tree-editor/treeExportTheme.js";
import { avatarPixelSize, avatarSvg, collectAvatarSources, loadExportAvatars } from "../src/features/tree/utils/tree-editor/treeExportAvatars.js";

test("normalizeExportScale accepts 1-4 and defaults to 3", () => {
  assert.equal(normalizeExportScale(2), 2);
  assert.equal(normalizeExportScale("4"), 4);
  assert.equal(normalizeExportScale(7), 3);
  assert.equal(normalizeExportScale(undefined), 3);
});

test("small trees keep the requested scale", () => {
  const info = decideRasterScale({ width: 2000, height: 1500, scale: 3 });
  assert.equal(info.scale, 3);
  assert.equal(info.limited, false);
  assert.equal(info.pixelWidth, 6000);
  assert.equal(info.pixelHeight, 4500);
});

test("huge trees are downscaled under side and area limits", () => {
  const wide = decideRasterScale({ width: 20000, height: 1000, scale: 4 });
  assert.equal(wide.limited, true);
  assert.ok(wide.pixelWidth <= MAX_CANVAS_SIDE);
  const big = decideRasterScale({ width: 12000, height: 12000, scale: 4 });
  assert.equal(big.limited, true);
  assert.ok(big.pixelWidth * big.pixelHeight <= MAX_CANVAS_PIXELS);
  const enormous = decideRasterScale({ width: 60000, height: 40000, scale: 3 });
  assert.ok(enormous.scale < 1);
  assert.ok(enormous.pixelWidth <= MAX_CANVAS_SIDE && enormous.pixelHeight <= MAX_CANVAS_SIDE);
});

test("content bounds cover cards and line points with padding", () => {
  const bounds = computeContentBounds(
    [{ x: 100, y: 50, width: 200, height: 80 }],
    ["M 0 10 L 500 10 L 500 400"],
    20,
  );
  assert.deepEqual(bounds, { x: -20, y: -10, width: 540, height: 430 });
});

test("empty content falls back to a default frame", () => {
  assert.deepEqual(computeContentBounds([], []), { x: 0, y: 0, width: 1200, height: 800 });
});

test("file name is ascii slug with timestamp and extension", () => {
  assert.equal(exportSlug("Nguyễn Đình / Họ"), "nguyen-dinh-ho");
  const name = exportFileName("Lê Văn", ".svg", new Date(2026, 0, 5, 9, 7));
  assert.equal(name, "gia-pha-le-van-20260105-0907.svg");
});

test("frame widens evenly for a long title and stays put otherwise", () => {
  const bounds = { x: 0, y: -10, width: 500, height: 300 };
  assert.equal(widenBoundsToFit(bounds, 300, 72), bounds);
  assert.deepEqual(widenBoundsToFit(bounds, 700, 72), { x: -172, y: -10, width: 844, height: 300 });
});

test("avatar sources: one per person, skips reference cards and people without photo", () => {
  const nodes = [
    { type: "single", person: { id: 1, avatar_url: "a" } },
    { type: "couple", husband: { id: 2, avatar_url: "b" }, wife: { id: 3 } },
    { type: "reference", person: { id: 4, avatar_url: "d" } },
    { type: "single", person: { id: 1, avatar_url: "a" } },
  ];
  assert.deepEqual(collectAvatarSources(nodes), [{ id: 1, url: "a" }, { id: 2, url: "b" }]);
});

test("a failed photo is counted and does not break the export", async () => {
  const load = async (url, size) => {
    if (url === "x?bad") throw new Error("403");
    return `data:${url}:${size}`;
  };
  const result = await loadExportAvatars([{ id: 1, url: "ok" }, { id: 2, url: "bad" }], { load, resolveUrl: (url) => `x?${url}` });
  assert.deepEqual([...result.avatars], [[1, "data:x?ok:192"]]);
  assert.equal(result.missing, 1);
});

test("slow photos stop at the total timeout and large trees use smaller photos", async () => {
  const load = (url, size, signal) => new Promise((resolve, reject) => signal.addEventListener("abort", () => reject(new Error("abort"))));
  const sources = Array.from({ length: 20 }, (_, index) => ({ id: index + 1, url: "slow" }));
  const result = await loadExportAvatars(sources, { load, totalTimeout: 20 });
  assert.equal(result.avatars.size, 0);
  assert.equal(result.missing, 20);
  assert.equal(avatarPixelSize(10), 192);
  assert.equal(avatarPixelSize(301), 96);
});

test("deceased photo is grey, living photo is not", () => {
  const shared = { href: "data:x", cx: 50, cy: 40, radius: 23, clipId: "a1" };
  assert.match(avatarSvg({ ...shared, deceased: true }), /filter="url\(#gray\)"/);
  assert.doesNotMatch(avatarSvg({ ...shared, deceased: false }), /filter=/);
});

test("initial skips notes in brackets and keeps Vietnamese letters", () => {
  assert.equal(initialOf("Nguyễn Văn Long (Cả)"), "L");
  assert.equal(initialOf("Nguyễn Thị Hằng(Út)"), "H");
  assert.equal(initialOf("Trần Văn Ân".normalize("NFD")), "Â");
  assert.equal(initialOf("(Cụ tổ)"), "T");
  assert.equal(initialOf("Lê Văn Đức - 2"), "Đ");
  assert.equal(initialOf(""), "?");
});

test("a word longer than the card is split instead of overflowing", () => {
  const ctx = { measureText: (value) => ({ width: value.length * 10 }) };
  assert.deepEqual(wrapText(ctx, "abcdefghij xy", 40, 5), ["abcd", "efgh", "ij", "xy"]);
  const clipped = wrapText(ctx, "abcdefghij", 40, 2);
  assert.deepEqual(clipped, ["abcd", "efg…"]);
  assert.deepEqual(wrapText(ctx, "ab cd", 50, 2), ["ab cd"]);
});
