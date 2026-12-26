// Đồ dùng chung cho test bản in gọn: phông thật, chữ tiếng Việt thật, dòng họ mẫu.
import { readFileSync } from "node:fs";
import { readFont } from "../../src/features/tree/model/export/ttfFont.js";
import { createPrintFonts } from "../../src/features/tree/utils/tree-editor/treeExportPrintFonts.js";
import { DEFAULT_TREE_EXPORT_OPTIONS } from "../../src/features/tree/utils/tree-editor/treeExportConfig.js";
import { buildSample } from "./treeSamples.js";

const locale = JSON.parse(readFileSync(new URL("../../src/i18n/locales/vi.json", import.meta.url), "utf8"));

export const t = (key, values = {}) => {
  const text = key.split(".").reduce((node, part) => node?.[part], locale);
  if (typeof text !== "string") throw new Error(`thiếu chữ ${key}`);
  return text.replace(/\{\{(\w+)\}\}/g, (_, name) => values[name]);
};

const fontOf = (name) => {
  const file = readFileSync(new URL(`../../src/features/tree/assets/fonts/NotoSansPrint-${name}.ttf`, import.meta.url));
  return readFont(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
};

export const fonts = createPrintFonts(fontOf("Regular"), fontOf("Bold"));

export const printInput = (scene, options = {}, extra = {}) => ({
  scene, clanName: "Họ Nguyễn", personName: "", treeStyle: {}, t, fonts,
  options: { ...DEFAULT_TREE_EXPORT_OPTIONS, scope: "all", layout: "fold", paper: "a3", ...options }, ...extra,
});

export const sceneOf = (name) => {
  const { people, families, childRows } = buildSample(name);
  return { people, families, childRows };
};
