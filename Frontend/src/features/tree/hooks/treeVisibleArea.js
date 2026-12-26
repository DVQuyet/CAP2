import { visibleViewport } from "../model/viewportFocus.js";

// Khung nổi che cây (vd khung trợ lý) thuộc tính năng khác nên nhận qua DOM: khung nào che cây thì gắn data-tree-cover.
const TREE_COVER_SELECTOR = "[data-tree-cover]";

export const visibleAreaOf = (viewport) => (
  visibleViewport(viewport.getBoundingClientRect(), document.querySelector(TREE_COVER_SELECTOR)?.getBoundingClientRect())
);
