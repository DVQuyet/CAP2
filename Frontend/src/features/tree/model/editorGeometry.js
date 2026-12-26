import { toInt } from "./geometry.js";

// Khoảng trống bên trái cây dành cho nhãn "Đời N".
export const GENERATION_LANE_GUTTER = 120;

export function buildGenerationLanes(displayNodes, showGenerations) {
  const byGeneration = new Map();
  displayNodes.forEach((node) => {
    const generation = toInt(node.generation, 0);
    if (!generation) return;
    const top = toInt(node.y, 0);
    const bottom = top + node.height;
    const current = byGeneration.get(generation);
    byGeneration.set(generation, current
      ? { top: Math.min(current.top, top), bottom: Math.max(current.bottom, bottom) }
      : { top, bottom });
  });
  if (!showGenerations || byGeneration.size < 2) return [];
  const left = Math.min(...displayNodes.map((node) => toInt(node.x, 0))) - GENERATION_LANE_GUTTER;
  const right = Math.max(...displayNodes.map((node) => toInt(node.x, 0) + node.width)) + 40;
  return [...byGeneration.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([generation, range], index) => ({
      generation,
      left: Math.max(0, left),
      top: range.top - 18,
      width: right - Math.max(0, left),
      height: range.bottom - range.top + 36,
      striped: index % 2 === 1,
    }));
}

export function normalizeSelectionRect(start, end) {
  const left = Math.min(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const right = Math.max(start.x, end.x);
  const bottom = Math.max(start.y, end.y);
  return {
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  };
}

export function nodeIntersectsRect(node, rect) {
  if (!node || !rect) return false;
  const nodeLeft = toInt(node.x, 0);
  const nodeTop = toInt(node.y, 0);
  const nodeRight = nodeLeft + Number(node.width || 0);
  const nodeBottom = nodeTop + Number(node.height || 0);
  const rectRight = rect.x + rect.width;
  const rectBottom = rect.y + rect.height;
  return nodeLeft <= rectRight && nodeRight >= rect.x && nodeTop <= rectBottom && nodeBottom >= rect.y;
}
