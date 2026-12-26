// Ảnh QR và ảnh bill của trang quỹ phải đi qua uploadImage (thu nhỏ ảnh, báo đúng giới hạn), không tự gửi FormData.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, memoryStorage, mount, settle, stubModule } from "./helpers.reactHarness.js";

const requests = [];
const notices = [];
let upload;
globalThis.localStorage = memoryStorage();
stubModule("services/api.js", {
  buildApiUrl: (path) => path,
  apiRequest: async (path) => {
    requests.push(path);
    if (path.endsWith("/campaigns/7")) return { campaign: { id: 7, name: "Giỗ tổ", amount_per_member: "300000.00" } };
    return { campaigns: [], transactions: [], members: [] };
  },
});
stubModule("api/mediaUpload.js", { uploadImage: (...args) => { upload = { ...deferred(), args }; return upload.promise; } });
stubModule("shared/utils/toast.js", { notify: (message) => notices.push(message) });
const { default: useMemberFund } = await import("../src/features/fund/hooks/useMemberFund.js");
const { default: useClanFund } = await import("../src/features/fund/hooks/useClanFund.js");

const file = { name: "bill.jpg", type: "image/jpeg", size: 9e6 };
const chosen = () => ({ target: { files: [file], value: "C:/bill.jpg" } });

test("ảnh bill: qua uploadImage, báo đang tải, gắn mediaId; chọn lại đúng tệp vừa lỗi vẫn nhận", async () => {
  const view = mount(() => useMemberFund());
  await view.result.openPayModal({ id: 7 });
  assert.equal(view.result.formData.amount, "300000");
  const event = chosen();
  view.result.handleUploadBill(event);
  assert.equal(event.target.value, "");
  assert.deepEqual(upload.args, [file, { usageType: "other" }]);
  assert.equal(view.result.uploading, true);
  upload.resolve({ mediaId: 55 });
  await settle();
  assert.equal(view.result.uploading, false);
  assert.equal(view.result.formData.evidence_media_id, 55);
  assert.ok(!requests.includes("/api/upload"));
});

test("ảnh bill quá lớn: hiện đúng câu của máy chủ thay cho câu chung", async () => {
  const view = mount(() => useMemberFund());
  await view.result.openPayModal({ id: 7 });
  view.result.handleUploadBill(chosen());
  upload.reject(Object.assign(new Error("Tệp 9 MB vượt giới hạn 5,9 MB."), { status: 413 }));
  await settle();
  assert.equal(notices.at(-1), "Tệp 9 MB vượt giới hạn 5,9 MB.");
});

test("ảnh QR của đợt thu: qua uploadImage và gắn vào form tạo đợt", async () => {
  const view = mount(() => useClanFund());
  view.result.createProps.handleQRUpload(chosen());
  assert.deepEqual(upload.args, [file, { usageType: "other" }]);
  assert.equal(view.result.createProps.uploading, true);
  upload.resolve({ mediaId: 56 });
  await settle();
  assert.equal(view.result.createProps.formData.qr_code_media_id, 56);
  assert.equal(view.result.createProps.uploading, false);
});
