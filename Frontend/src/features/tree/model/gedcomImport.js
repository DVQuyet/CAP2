import i18n from "i18next";
import { localizedPlanName } from "../../../shared/utils/planName.js";

export const MAX_GEDCOM_BYTES = 5 * 1024 * 1024;
export const GEDCOM_ACTIONS = ["skip", "merge", "create"];

export function fileIssue(file) {
  if (!file) return null;
  if (!/\.ged$/i.test(file.name)) return "extension";
  return file.size > MAX_GEDCOM_BYTES ? "size" : null;
}

// Candidates identified by importRef are other records in the file, without a saved person ID.
export function mergeTargets(row) {
  return row.candidates.filter(({ id }) => Number.isSafeInteger(Number(id)) && Number(id) > 0);
}

export function isResolved(row, choice) {
  if (!GEDCOM_ACTIONS.includes(choice?.action)) return false;
  if (choice.action !== "merge") return true;
  return mergeTargets(row).some(({ id }) => Number(id) === Number(choice.targetPersonId));
}

export function buildDecisions(rows, choices) {
  return rows.filter((row) => isResolved(row, choices[row.importRef])).map(({ importRef }) => {
    const { action, targetPersonId } = choices[importRef];
    return action === "merge"
      ? { importRef, action, targetPersonId: Number(targetPersonId) }
      : { importRef, action };
  });
}

export function planBulkDecisions(rows, selected, choices, action) {
  const changes = {};
  const selectedRows = rows.filter(({ importRef }) => selected.has(importRef));
  if (!GEDCOM_ACTIONS.includes(action)) return { changes, eligible: 0, remaining: selectedRows.length, replaced: 0 };
  const targets = new Map();
  const targetUses = new Map();
  if (action === "merge") {
    for (const row of selectedRows) {
      const candidates = mergeTargets(row);
      if (candidates.length !== 1) continue;
      const target = Number(candidates[0].id);
      targets.set(row.importRef, target);
      targetUses.set(target, (targetUses.get(target) || 0) + 1);
    }
    for (const row of rows) {
      const choice = choices[row.importRef];
      if (choice?.action !== "merge" || !isResolved(row, choice)) continue;
      const target = Number(choice.targetPersonId);
      if (targets.get(row.importRef) === target) continue;
      targetUses.set(target, (targetUses.get(target) || 0) + 1);
    }
  }

  for (const { importRef } of selectedRows) {
    const target = targets.get(importRef);
    if (action === "merge" && targetUses.get(target) !== 1) continue;
    changes[importRef] = action === "merge" ? { action, targetPersonId: target } : { action };
  }

  const affected = Object.keys(changes);
  const replaced = affected.filter((ref) => choices[ref]?.action &&
    (choices[ref].action !== action || (action === "merge" && Number(choices[ref].targetPersonId) !== changes[ref].targetPersonId))).length;
  return { changes, eligible: affected.length, remaining: selectedRows.length - affected.length, replaced };
}

export function importSummary(people, decisions) {
  const merged = decisions.filter(({ action }) => action === "merge").length;
  const skipped = decisions.filter(({ action }) => action === "skip").length;
  return { created: people.length - merged - skipped, merged, skipped };
}

const errorKeys = {
  DECISION_REQUIRED: "decisionRequired",
  INVALID_MERGE_TARGET: "invalidTarget",
  INVALID_DECISIONS: "decisionRequired",
  INVALID_FAMILY: "invalidFamily",
  ANCESTRY_CYCLE: "ancestryCycle",
  PREVIEW_STALE: "stale",
  IDEMPOTENCY_CONFLICT: "conflict",
  FILE_LIMIT: "size",
  PEOPLE_LIMIT: "peopleLimit",
  PERSON_LIMIT_REACHED: "planLimit",
  ENCODING: "encoding",
  VERSION: "version",
  SYNTAX: "structure",
  STRUCTURE: "structure",
  CONTINUATION: "structure",
  TRAILER: "trailer",
  DUPLICATE_REF: "duplicateRef",
  MISSING_REF: "missingRef",
  UPLOAD: "upload",
};

// Dòng họ chạm giới hạn số người của gói (máy chủ trả 409). Có số thì đưa vào câu, không có thì dùng câu chung.
function planLimitIssue(error) {
  const billing = error.billing || error.data?.billing || error.data || {};
  const limit = Number(billing.person_limit);
  const current = Number(billing.current_people);
  const counted = billing.person_limit != null && billing.current_people != null && Number.isFinite(limit) && Number.isFinite(current);
  if (!counted) return { key: "planLimit", recovery: "edit" };
  const overBy = Number(error.data?.over_by ?? error.over_by);
  if (!Number.isSafeInteger(overBy) || overBy <= 0) return { key: "planLimitCount", values: { limit, current }, recovery: "edit" };
  const plan = localizedPlanName(billing, i18n.t);
  return { key: plan ? "planLimitDetail" : "planLimitOver", values: { limit, current, overBy, plan }, recovery: "edit" };
}

export function classifyImportError(error, phase) {
  const { status, code, data } = error || {};
  const line = data?.line;
  if ((code || data?.code) === "PERSON_LIMIT_REACHED") return planLimitIssue(error);
  if (status === 401 || status === 403) return { key: "forbidden", recovery: "close" };
  const key = Object.hasOwn(errorKeys, code) ? errorKeys[code] : null;
  if (phase === "commit" && (!status || status >= 500)) return { key: "unknown", recovery: "replay" };
  if (key === "stale" || key === "conflict") return { key, recovery: "refresh" };
  if (status === 413 || key === "size" || key === "peopleLimit") return { key: key || "size", line, recovery: "changeFile" };
  if (key) {
    const edit = ["decisionRequired", "invalidTarget", "invalidFamily", "ancestryCycle"].includes(key);
    const issue = { key, line, recovery: edit ? "edit" : "changeFile" };
    // Chỉ dùng hướng dẫn sửa tệp từ bộ đọc GEDCOM, không hiện thông báo lỗi nội bộ.
    if (status === 400 && ["structure", "invalidFamily"].includes(key) && Number.isInteger(line) && line > 0 &&
        typeof data.message === "string" && data.message.length <= 500 && data.message.trim()) {
      issue.detailVi = data.message.trim();
    }
    return issue;
  }
  return { key: phase === "preview" ? "previewFailed" : "commitFailed", line, recovery: "retry" };
}

export function gedcomImportForm(file, clanId, confirmation) {
  const body = new FormData();
  body.append("file", file);
  if (clanId != null) body.append("clan_id", String(clanId));
  if (confirmation) {
    body.append("preview_hash", confirmation.previewHash);
    body.append("idempotency_key", confirmation.idempotencyKey);
    body.append("decisions", JSON.stringify(confirmation.decisions));
  }
  return body;
}
