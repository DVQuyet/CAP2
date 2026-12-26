// Cấu hình hiển thị của cây: các quan hệ giữa hằng số mà bố cục cây và bản xuất đang dựa vào.
import test from "node:test";
import assert from "node:assert/strict";
import * as config from "../src/features/tree/utils/tree-editor/treeDisplayConfig.js";

const {
  TREE_DISPLAY_MODE, TREE_CARD_ORIENTATION, TREE_DISPLAY_CONFIGS, getTreeDisplayConfig, TREE_CARD_CONFIG, TREE_LAYOUT_CONFIG, TREE_LINE_CONFIG,
  TREE_THEME, TREE_THEMES, TREE_THEME_BACKGROUNDS, WEB_PERSON_SLOT_WIDTH, WEB_PERSON_SLOT_HEIGHT, WEB_CARD_WIDTH, WEB_CARD_HEIGHT,
} = config;
const positive = (value) => typeof value === "number" && Number.isFinite(value) && value > 0;

test("every display mode has a config; an unknown mode falls back to the detail view", () => {
  const modes = Object.values(TREE_DISPLAY_MODE);
  assert.ok(modes.length >= 2 && new Set(modes).size === modes.length);
  assert.deepEqual(Object.keys(TREE_DISPLAY_CONFIGS).sort(), [...modes].sort());
  modes.forEach((mode) => assert.equal(getTreeDisplayConfig(mode), TREE_DISPLAY_CONFIGS[mode]));
  [undefined, null, "", "khong-co", 7].forEach((mode) => assert.equal(getTreeDisplayConfig(mode), TREE_DISPLAY_CONFIGS[TREE_DISPLAY_MODE.DETAIL]));
  // Hai chế độ chỉ khác nhau ở chỗ có hiện dòng phụ hay không; kích thước thẻ như nhau nên đổi chế độ không xô lệch cây.
  const [overview, detail] = [TREE_DISPLAY_CONFIGS[TREE_DISPLAY_MODE.OVERVIEW], TREE_DISPLAY_CONFIGS[TREE_DISPLAY_MODE.DETAIL]];
  assert.deepEqual(Object.keys(overview), Object.keys(detail));
  assert.deepEqual([overview.cardWidth, overview.cardHeight], [detail.cardWidth, detail.cardHeight]);
  assert.deepEqual([overview.showMeta, detail.showMeta], [false, true]);
});

test("a couple card is two person slots side by side, as tall as one slot", () => {
  assert.equal(WEB_CARD_WIDTH, 2 * WEB_PERSON_SLOT_WIDTH);
  assert.equal(WEB_CARD_HEIGHT, WEB_PERSON_SLOT_HEIGHT);
  assert.equal(config.WEB_VERTICAL_CARD_WIDTH, WEB_PERSON_SLOT_WIDTH);
  assert.equal(config.WEB_VERTICAL_PERSON_SLOT_WIDTH, WEB_PERSON_SLOT_WIDTH);
  Object.values(TREE_DISPLAY_CONFIGS).forEach((item) => assert.deepEqual([item.cardWidth, item.cardHeight], [WEB_CARD_WIDTH, WEB_CARD_HEIGHT]));
  // Ô của một người trong thuật toán tự sắp xếp chính là ô trên màn hình, không co giãn.
  assert.deepEqual([TREE_CARD_CONFIG.width, TREE_CARD_CONFIG.minWidth, TREE_CARD_CONFIG.maxWidth], Array(3).fill(WEB_PERSON_SLOT_WIDTH));
  assert.deepEqual([TREE_CARD_CONFIG.height, TREE_CARD_CONFIG.minHeight, TREE_CARD_CONFIG.maxHeight], Array(3).fill(WEB_PERSON_SLOT_HEIGHT));
});

test("every size is a positive finite number", () => {
  Object.entries(config).filter(([name]) => /^(WEB_|COUPLE_|SINGLE_|NAME_|META_)/.test(name)).forEach(([name, value]) => assert.ok(positive(value), name));
  const numbers = (object) => Object.entries(object).filter(([, value]) => typeof value === "number");
  [TREE_CARD_CONFIG, TREE_LINE_CONFIG, ...Object.values(TREE_DISPLAY_CONFIGS)].forEach((object) => {
    assert.ok(numbers(object).length > 0);
    numbers(object).forEach(([name, value]) => assert.ok(positive(value), name));
  });
  // Khoảng cách được phép bằng 0 (vợ chồng liền nhau) nhưng không âm.
  numbers(TREE_LAYOUT_CONFIG).forEach(([name, value]) => assert.ok(Number.isFinite(value) && value >= 0, name));
  assert.equal(Object.keys(TREE_LAYOUT_CONFIG).length, numbers(TREE_LAYOUT_CONFIG).length);
  assert.ok(TREE_LAYOUT_CONFIG.generationGap > 0 && TREE_LAYOUT_CONFIG.siblingGap > 0);
  assert.equal(TREE_LINE_CONFIG.lineWidth, config.WEB_LINE_WIDTH);
});

test("every theme has a default background; orientations are distinct", () => {
  assert.deepEqual([...TREE_THEMES].sort(), Object.values(TREE_THEME).sort());
  assert.equal(new Set(TREE_THEMES).size, TREE_THEMES.length);
  TREE_THEMES.forEach((theme) => assert.match(TREE_THEME_BACKGROUNDS[theme] || "", /^#[0-9a-f]{6}$/i, theme));
  assert.deepEqual(Object.keys(TREE_THEME_BACKGROUNDS).sort(), [...TREE_THEMES].sort());
  assert.equal(new Set(Object.values(TREE_THEME_BACKGROUNDS)).size, TREE_THEMES.length);
  assert.equal(new Set(Object.values(TREE_CARD_ORIENTATION)).size, 2);
});
