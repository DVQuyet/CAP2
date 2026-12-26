import assert from "node:assert/strict";
import test from "node:test";
import { classifyLayoutSave } from "../src/features/tree/hooks/layoutSaveRevision.js";
import { decideRevisionAction } from "../src/features/tree/model/treeRevision.js";

test("a contiguous save advances the known revision without reloading on the next poll", () => {
  const save = classifyLayoutSave({ previous_revision: "100", revision: "105" }, "100");
  assert.deepEqual(save, { kind: "adopt", revision: "105" });
  assert.equal(decideRevisionAction({ known: save.revision, incoming: "105" }), "none");
});

test("an intervening write leaves the watcher to reload or defer while busy", () => {
  const save = classifyLayoutSave({ previous_revision: "103", revision: "105" }, "100");
  assert.deepEqual(save, { kind: "check", incoming: "105" });
  assert.equal(decideRevisionAction({ known: "100", incoming: save.incoming }), "reload");
  assert.equal(decideRevisionAction({ known: "100", incoming: save.incoming, busy: true }), "defer");
});

test("a save already adopted through the socket needs no second update", () => {
  assert.deepEqual(classifyLayoutSave({ previous_revision: "100", revision: "105" }, "105"), { kind: "unchanged" });
});

test("a response without both revisions leaves the old save behavior in place", () => {
  for (const response of [undefined, {}, { revision: "105" }, { previous_revision: "100" }]) {
    assert.deepEqual(classifyLayoutSave(response, "100"), { kind: "ignore" });
  }
});

test("invalid, unsafe or backwards revisions cannot be adopted", () => {
  for (const value of [null, "abc", -1, "-1", "", 1.5, true, "9007199254740992"]) {
    assert.deepEqual(classifyLayoutSave({ previous_revision: "100", revision: value }, "100"), { kind: "ignore" });
    assert.deepEqual(classifyLayoutSave({ previous_revision: value, revision: "105" }, "100"), { kind: "ignore" });
  }
  assert.deepEqual(classifyLayoutSave({ previous_revision: "100", revision: "99" }, "100"), { kind: "ignore" });
});
