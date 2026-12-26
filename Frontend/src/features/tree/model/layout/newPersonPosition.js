import { CARD_HEIGHT, CARD_WIDTH, SIBLING_GAP } from "../config.js";
import { asArray, toInt } from "../geometry.js";
import { hasManualPosition } from "./generationRows.js";

const STEP = CARD_WIDTH + SIBLING_GAP;
export const AUTO_POSITION = Object.freeze({ tree_x: 0, tree_y: 0 }); // 0, 0 = chưa có vị trí riêng, cây tự xếp chỗ

const byId = (people, id) => asArray(people).find((person) => Number(person.id) === Number(id));

const isTaken = (people, x, y) => asArray(people).some((person) =>
  Math.abs(toInt(person.tree_x) - x) < CARD_WIDTH && Math.abs(toInt(person.tree_y) - y) < CARD_HEIGHT);

// Vị trí lưu cho người vừa thêm. Trước đây luôn lưu chỗ ngay dưới (hoặc cạnh) người nguồn: hai người con của cùng cha mẹ đè lên nhau
// và bị coi là đã kéo tay nên không bao giờ được xếp lại.
//   savedPeople: dữ liệu máy chủ (0, 0 khi chưa kéo tay); people: vị trí đang vẽ; autoPeople: kết quả tự sắp xếp.
export function newPersonPosition({ wanted, sourceId, savedPeople, people, autoPeople }) {
  const source = byId(people, sourceId);
  if (!source) return AUTO_POSITION;
  const auto = byId(autoPeople, sourceId);
  const dragged = auto && (toInt(source.tree_x) !== toInt(auto.tree_x) || toInt(source.tree_y) !== toInt(auto.tree_y));
  if (!dragged && !hasManualPosition(byId(savedPeople, sourceId) || {})) return AUTO_POSITION;
  let x = toInt(wanted.tree_x);
  const y = toInt(wanted.tree_y);
  while (isTaken(people, x, y)) x += STEP;
  return { tree_x: x, tree_y: y };
}
