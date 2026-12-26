import { clamp } from "./treePersonUtils.js";
import { TREE_CARD_ORIENTATION, TREE_THEME, TREE_THEMES } from "./treeDisplayConfig.js";

export const DEFAULT_TREE_TITLE_LABEL = {
  x: 60,
  y: 42,
  color: "#7d1f13",
  fontSize: 42,
};
const DEFAULT_TREE_STYLE = {
  cardOrientation: TREE_CARD_ORIENTATION.HORIZONTAL,
  theme: TREE_THEME.TRADITIONAL,
  // null = dùng màu nền của chủ đề.
  backgroundColor: null,
  fontSize: 17,
};
// Màu nền mặc định cũ; dữ liệu đã lưu với màu này được coi là "chưa chọn màu riêng".
const LEGACY_DEFAULT_BACKGROUND = "#f8f2e8";

// Giữ tiêu đề luôn nằm trong vùng an toàn của canvas.
// Local layout draft is disabled by default; database layout is the canonical source.
const TREE_TITLE_SAFE_BOUNDS = {
  minX: 16,
  minY: 16,
  maxX: 1600,
  maxY: 520,
};

const normalizeHexColor = (value, fallback) => (
  /^#[0-9a-f]{6}$/i.test(String(value || "")) ? String(value) : fallback
);

export const normalizeTreeStyle = (value) => {
  const source = value && typeof value === "object" ? value : {};
  const fontSize = Number(source.fontSize ?? source.font_size);
  return {
    cardOrientation: source.cardOrientation === TREE_CARD_ORIENTATION.VERTICAL
      ? TREE_CARD_ORIENTATION.VERTICAL
      : TREE_CARD_ORIENTATION.HORIZONTAL,
    theme: TREE_THEMES.includes(source.theme) ? source.theme : DEFAULT_TREE_STYLE.theme,
    backgroundColor: (() => {
      const color = normalizeHexColor(source.backgroundColor ?? source.background_color, null);
      return color && color.toLowerCase() !== LEGACY_DEFAULT_BACKGROUND ? color : null;
    })(),
    fontSize: Number.isFinite(fontSize) ? clamp(fontSize, 12, 28) : DEFAULT_TREE_STYLE.fontSize,
    titleLabel: normalizeTreeTitleLabel(source.titleLabel || source.title_label),
    showGenerations: (source.showGenerations ?? source.show_generations) === true, // dải và nhãn "Đời N": mặc định ẩn
  };
};

export const normalizeTreeTitleLabel = (value) => {
  const source = value && typeof value === "object" ? value : {};
  const x = Number(source.x);
  const y = Number(source.y);
  const fontSize = Number(source.fontSize ?? source.font_size);
  const color = /^#[0-9a-f]{6}$/i.test(String(source.color || ""))
    ? String(source.color)
    : DEFAULT_TREE_TITLE_LABEL.color;

  return {
    x: Number.isFinite(x) ? clamp(x, TREE_TITLE_SAFE_BOUNDS.minX, TREE_TITLE_SAFE_BOUNDS.maxX) : DEFAULT_TREE_TITLE_LABEL.x,
    y: Number.isFinite(y) ? clamp(y, TREE_TITLE_SAFE_BOUNDS.minY, TREE_TITLE_SAFE_BOUNDS.maxY) : DEFAULT_TREE_TITLE_LABEL.y,
    color,
    fontSize: Number.isFinite(fontSize) ? clamp(fontSize, 18, 96) : DEFAULT_TREE_TITLE_LABEL.fontSize,
  };
};
