import { ZOOM_LEVEL_FAR_BELOW, zoomLevelFor } from "../utils/tree-editor/treeViewport.js";

// Ở đúng 35% thẻ vẫn cần nhãn ngắn. Tên gọi đã có sẵn trong CardPersonBody.
export const cardZoomLevel = (scale) => scale <= ZOOM_LEVEL_FAR_BELOW ? "far" : zoomLevelFor(scale);

export function cardMiddleName(fullName) {
  const words = fullName.trim().split(/\s+/);
  return words.length > 2 ? words.at(-2) : "";
}
