import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDecisions, classifyImportError, fileIssue, gedcomImportForm, importSummary,
  isResolved, MAX_GEDCOM_BYTES, planBulkDecisions,
} from "../src/features/tree/model/gedcomImport.js";

const rows = [
  { importRef: "@I1@", candidates: [{ id: 7 }] },
  { importRef: "@I2@", candidates: [{ id: 8 }, { id: 9 }] },
  { importRef: "@I3@", candidates: [{ importRef: "@I1@" }] },
  { importRef: "@I4@", candidates: [{ id: 7 }] },
];

test("checks the GEDCOM extension and inclusive 5 MiB upload limit", () => {
  assert.equal(fileIssue({ name: "Gia pha.GED", size: MAX_GEDCOM_BYTES }), null);
  assert.equal(fileIssue({ name: "Gia pha.ged", size: MAX_GEDCOM_BYTES + 1 }), "size");
  assert.equal(fileIssue({ name: "Gia pha.ged.txt", size: 99 }), "extension");
});

test("a merge requires a saved target offered for that record", () => {
  assert.equal(isResolved(rows[0], { action: "merge" }), false);
  assert.equal(isResolved(rows[0], { action: "merge", targetPersonId: 8 }), false);
  assert.equal(isResolved(rows[2], { action: "merge", targetPersonId: "@I1@" }), false);
  assert.equal(isResolved(rows[0], { action: "merge", targetPersonId: "7" }), true);
  assert.equal(isResolved(rows[2], { action: "unknown" }), false);
});

test("builds ordered decisions without invalid targets or implicit creates", () => {
  const choices = {
    "@I1@": { action: "merge", targetPersonId: "7" },
    "@I2@": { action: "skip", targetPersonId: "9" },
    "@I3@": { action: "create" },
    "@I4@": { action: "merge" },
    "@other@": { action: "skip" },
  };
  const decisions = buildDecisions(rows, choices);
  assert.deepEqual(decisions, [
    { importRef: "@I1@", action: "merge", targetPersonId: 7 },
    { importRef: "@I2@", action: "skip" },
    { importRef: "@I3@", action: "create" },
  ]);
  assert.deepEqual(importSummary(Array(5), decisions), { created: 3, merged: 1, skipped: 1 });
});

test("bulk skip and create affect selected rows and count overwritten decisions", () => {
  const choices = { "@I1@": { action: "merge", targetPersonId: 7 }, "@I2@": { action: "skip" } };
  const selected = new Set(["@I1@", "@I2@"]);
  assert.deepEqual(planBulkDecisions(rows, selected, choices, "skip"), {
    changes: { "@I1@": { action: "skip" }, "@I2@": { action: "skip" } }, eligible: 2, remaining: 0, replaced: 1,
  });
  assert.equal(planBulkDecisions(rows, selected, choices, "create").replaced, 2);
  assert.equal(choices["@I1@"].action, "merge");
});

test("bulk merge leaves ambiguous, missing, and shared targets for individual review", () => {
  const selected = new Set(["@I1@", "@I2@", "@I3@"]);
  assert.deepEqual(planBulkDecisions(rows, selected, {}, "merge"), {
    changes: { "@I1@": { action: "merge", targetPersonId: 7 } }, eligible: 1, remaining: 2, replaced: 0,
  });
  assert.equal(planBulkDecisions(rows, new Set(rows.map(({ importRef }) => importRef)), {}, "merge").eligible, 0);
  assert.equal(planBulkDecisions(rows, selected, { "@I4@": { action: "merge", targetPersonId: 7 } }, "merge").eligible, 0);
});

test("routes stale, rejected and unconfirmed requests to their recovery actions", () => {
  assert.deepEqual(classifyImportError({ status: 409, code: "PREVIEW_STALE" }, "commit"), { key: "stale", recovery: "refresh" });
  assert.deepEqual(classifyImportError({ status: 409, code: "IDEMPOTENCY_CONFLICT" }, "commit"), { key: "conflict", recovery: "refresh" });
  assert.equal(classifyImportError({ status: 400, code: "DECISION_REQUIRED" }, "commit").recovery, "edit");
  assert.equal(classifyImportError({ status: 400, code: "INVALID_MERGE_TARGET" }, "commit").recovery, "edit");
  assert.equal(classifyImportError({ status: 400, code: "ANCESTRY_CYCLE" }, "commit").recovery, "edit");
  assert.equal(classifyImportError({ status: 403 }, "commit").recovery, "close");
  assert.equal(classifyImportError({ status: 413 }, "preview").key, "size");
  assert.equal(classifyImportError({ status: 413, code: "PEOPLE_LIMIT" }, "preview").key, "peopleLimit");
  assert.equal(classifyImportError({ status: 400, code: "ENCODING", data: { line: 3 } }, "preview").line, 3);
  assert.equal(classifyImportError({ status: 503 }, "commit").recovery, "replay");
  assert.equal(classifyImportError(new TypeError("disconnected"), "commit").recovery, "replay");
  assert.equal(classifyImportError(new TypeError("disconnected"), "preview").recovery, "retry");
});

test("creates the multipart contract and repeats the same confirmation on retry", async () => {
  const file = new File(["0 HEAD\n0 TRLR"], "cay.ged");
  const preview = gedcomImportForm(file);
  assert.deepEqual([...preview.keys()], ["file"]);
  assert.equal(preview.get("file").name, "cay.ged");
  assert.equal(await preview.get("file").text(), await file.text());
  assert.equal(gedcomImportForm(file, 21).get("clan_id"), "21");

  const confirmation = {
    previewHash: "preview-hash",
    idempotencyKey: "same-confirmation",
    decisions: [{ importRef: "@I1@", action: "merge", targetPersonId: 7 }],
  };
  const form = gedcomImportForm(file, 21, confirmation);
  assert.deepEqual([...form.keys()], ["file", "clan_id", "preview_hash", "idempotency_key", "decisions"]);
  assert.equal(form.get("preview_hash"), confirmation.previewHash);
  assert.equal(form.get("idempotency_key"), confirmation.idempotencyKey);
  assert.deepEqual(JSON.parse(form.get("decisions")), confirmation.decisions);
  assert.deepEqual([...gedcomImportForm(file, 21, confirmation)], [...form]);
});

test("keeps actionable Vietnamese GEDCOM details only for known file errors with a line", () => {
  for (const code of ["STRUCTURE", "SYNTAX", "INVALID_FAMILY"]) {
    const data = { line: 4, message: "Kiểm tra hộ @F9@." };
    const issue = classifyImportError({ code, status: 400, data }, "preview");
    assert.equal(issue.detailVi, data.message);
    assert.equal(issue.line, 4);
    assert.equal(issue.recovery, code === "INVALID_FAMILY" ? "edit" : "changeFile");
    for (const overrides of [{ status: 500 }, { code: "UNKNOWN" }, { data: { message: "raw" } },
      { data: { line: 4, message: { raw: true } } }, { data: { line: 4, message: "a".repeat(501) } }]) {
      assert.equal(classifyImportError({ code, status: 400, data, ...overrides }, "preview").detailVi, undefined);
    }
  }
});
