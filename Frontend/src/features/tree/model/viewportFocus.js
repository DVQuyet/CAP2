import { centerX, toInt } from "./geometry.js";

export function findTopCard(nodes, top, center, preferCouple) {
  let closest;
  for (const node of nodes) {
    if (toInt(node.y) !== top) continue;
    const members = preferCouple ? node.personIds?.length ?? 1 : 1;
    const closestMembers = preferCouple ? closest?.personIds?.length ?? 1 : 1;
    if (!closest || members > closestMembers ||
      (members === closestMembers && Math.abs(centerX(node) - center) < Math.abs(centerX(closest) - center))) closest = node;
  }
  return closest;
}
