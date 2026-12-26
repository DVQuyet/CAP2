// Đồng bộ cây nhiều người cùng sửa: quyết định "tải lại hay hoãn" và cách đọc sự kiện socket.
import test from "node:test";
import assert from "node:assert/strict";
import {
  REVISION_MIN_GAP_MS, REVISION_POLL_MS, REVISION_RETRY_MS, classifyTreeEvent, decideRevisionAction, isTreeBusy,
  normalizeRevision, shouldAskRevision, shouldRequestReload,
} from "../src/features/tree/model/treeRevision.js";
import { createLayoutWriter } from "../src/features/tree/utils/tree-editor/layoutWriter.js";
import { buildLayoutBatch, enqueueLayoutInto } from "../src/features/tree/utils/tree-editor/treeEditorOps.js";

test("chu kỳ hỏi nằm trong 45–60 giây", () => {
  assert.ok(REVISION_POLL_MS >= 45000 && REVISION_POLL_MS <= 60000);
});

test("số không đổi thì không tải gì", () => {
  assert.equal(decideRevisionAction({ known: "100", incoming: "100", busy: false }), "none");
  assert.equal(decideRevisionAction({ known: "100", incoming: 100, busy: true }), "none");
});

test("số đổi và đang rảnh thì tải lại; đang bận thì hoãn", () => {
  assert.equal(decideRevisionAction({ known: "100", incoming: "101", busy: false }), "reload");
  assert.equal(decideRevisionAction({ known: "100", incoming: "101", busy: true }), "defer");
  // Máy chủ khởi động lại: số mới có thể khác hẳn, vẫn là "đổi".
  assert.equal(decideRevisionAction({ known: "900", incoming: "50", busy: false }), "reload");
});

test("hỏi lỗi hoặc chưa biết số của bản đang hiện thì không tải lại theo số", () => {
  assert.equal(decideRevisionAction({ known: "100", incoming: null, busy: false }), "none");
  assert.equal(decideRevisionAction({ known: null, incoming: "101", busy: false }), "none");
  assert.equal(decideRevisionAction({ known: undefined, incoming: "", busy: false }), "none");
});

test("socket báo có người sửa (force): thiếu số vẫn tải lại, trùng số đã có thì thôi", () => {
  assert.equal(decideRevisionAction({ known: null, incoming: null, busy: false, force: true }), "reload");
  assert.equal(decideRevisionAction({ known: "100", incoming: null, busy: true, force: true }), "defer");
  assert.equal(decideRevisionAction({ known: "100", incoming: "101", busy: true, force: true }), "defer");
  assert.equal(decideRevisionAction({ known: "101", incoming: "101", busy: false, force: true }), "none");
});

test("bận = đang mở form, đang lưu, đang kéo hoặc còn bố cục chưa lưu", () => {
  assert.equal(isTreeBusy({}), false);
  assert.equal(isTreeBusy(), false);
  for (const key of ["formOpen", "saving", "dragging", "pendingLayout"]) {
    assert.equal(isTreeBusy({ [key]: true }), true, key);
  }
});

test("chỉ hỏi khi tab đang hiện và không hỏi dồn", () => {
  const now = 1_000_000;
  assert.equal(shouldAskRevision({ visible: false, now, lastAskedAt: 0 }), false);
  assert.equal(shouldAskRevision({ visible: true, now, lastAskedAt: 0 }), true);
  assert.equal(shouldAskRevision({ visible: true, now, lastAskedAt: now - REVISION_MIN_GAP_MS + 1 }), false);
  assert.equal(shouldAskRevision({ visible: true, now, lastAskedAt: now - REVISION_MIN_GAP_MS }), true);
});

test("không gọi tải lại hai lần cho cùng một số khi lần trước còn đang chạy", () => {
  const now = 1_000_000;
  assert.equal(shouldRequestReload({ incoming: "101", requested: { revision: null, at: 0 }, now }), true);
  assert.equal(shouldRequestReload({ incoming: "101", requested: { revision: "101", at: now - 1000 }, now }), false);
  assert.equal(shouldRequestReload({ incoming: "102", requested: { revision: "101", at: now - 1000 }, now }), true);
  assert.equal(shouldRequestReload({ incoming: null, requested: { revision: null, at: now - 1000 }, now }), true);
  // Lần tải trước có thể đã lỗi: quá hạn thì cho gọi lại.
  assert.equal(shouldRequestReload({ incoming: "101", requested: { revision: "101", at: now - REVISION_RETRY_MS }, now }), true);
});

test("sự kiện của dòng họ khác bị bỏ qua", () => {
  const event = classifyTreeEvent({ payload: { clan_id: 9, action: "person_updated", revision: "5" }, clanId: 4, known: "1" });
  assert.deepEqual(event, { kind: "ignore" });
});

test("người khác sửa dữ liệu: so số và buộc xem lại; chính mình sửa thì đánh dấu self", () => {
  const payload = { clan_id: 4, action: "person_updated", revision: "101", previous_revision: "100", actor_account_id: 7 };
  assert.deepEqual(classifyTreeEvent({ payload, clanId: 4, known: "100", selfAccountId: 3 }),
    { kind: "check", incoming: "101", force: true, self: false });
  assert.deepEqual(classifyTreeEvent({ payload, clanId: 4, known: "100", selfAccountId: "7" }),
    { kind: "check", incoming: "101", force: true, self: true });
  // Máy chủ bản cũ không gửi số: vẫn phải xem lại.
  assert.deepEqual(classifyTreeEvent({ payload: { clan_id: 4, action: "person_created" }, clanId: 4, known: "100", selfAccountId: 3 }),
    { kind: "check", incoming: null, force: true, self: false });
});

test("đổi bố cục nối tiếp đúng bản đang hiện: chỉ ghi nhận số, không tải lại", () => {
  const payload = { clan_id: 4, action: "tree_layout_updated", revision: "101", previous_revision: "100" };
  assert.deepEqual(classifyTreeEvent({ payload, clanId: 4, known: "100" }), { kind: "adopt", revision: "101" });
});

test("đổi bố cục nhưng mình đã sót một lần ghi ở giữa: phải so số", () => {
  const payload = { clan_id: 4, action: "tree_layout_updated", revision: "102", previous_revision: "101" };
  const event = classifyTreeEvent({ payload, clanId: 4, known: "100" });
  assert.deepEqual(event, { kind: "check", incoming: "102", force: false, self: false });
  assert.equal(decideRevisionAction({ known: "100", incoming: event.incoming, busy: false, force: event.force }), "reload");
  assert.deepEqual(classifyTreeEvent({ payload: { clan_id: 4, action: "tree_layout_updated" }, clanId: 4, known: "100" }), { kind: "ignore" });
});

test("normalizeRevision: rỗng thành null, còn lại thành chuỗi", () => {
  assert.equal(normalizeRevision(""), null);
  assert.equal(normalizeRevision(undefined), null);
  assert.equal(normalizeRevision(1766700000000), "1766700000000");
});

test("hàng đợi bố cục báo còn việc chưa lưu cho tới khi gửi xong", async () => {
  let release;
  const saved = new Promise((resolve) => { release = resolve; });
  const writer = createLayoutWriter({
    enqueue: (pending, changes) => enqueueLayoutInto(pending, changes, (size) => size),
    build: (pending) => buildLayoutBatch(pending, 4, "client-a"),
    save: () => saved,
    restore: () => {},
    onError: () => {},
  }, { setTimeout: () => 1, clearTimeout: () => {} });
  const detach = writer.attach();
  assert.equal(writer.hasPendingLayout(), false);
  writer.enqueueLayoutChanges({ nodes: [{ person_id: 1, tree_x: 10, tree_y: 20 }] });
  assert.equal(writer.hasPendingLayout(), true);
  const flushing = writer.flushLayoutChanges();
  assert.equal(writer.hasPendingLayout(), true); // đang gửi vẫn tính là chưa lưu
  release();
  assert.equal(await flushing, true);
  assert.equal(writer.hasPendingLayout(), false);
  detach();
});
