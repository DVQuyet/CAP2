import { normalizeRevision } from "../model/treeRevision.js";

function responseRevision(value) {
  if (typeof value !== "number" && (typeof value !== "string" || !/^(0|[1-9][0-9]*)$/.test(value))) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? normalizeRevision(value) : null;
}

export function classifyLayoutSave(response, known) {
  const previous = responseRevision(response?.previous_revision);
  const revision = responseRevision(response?.revision);
  if (previous === null || revision === null || Number(revision) < Number(previous)) return { kind: "ignore" };

  const current = normalizeRevision(known);
  // Socket có thể đã báo cùng lần ghi trước khi HTTP trả về.
  if (revision === current) return { kind: "unchanged" };
  if (previous === current) return { kind: "adopt", revision };
  return { kind: "check", incoming: revision };
}
