// Báo nộp quỹ: hẹn giờ đóng hộp và phản hồi về muộn không được đụng tới hộp vừa mở lại.
import test from "node:test";
import assert from "node:assert/strict";
import { deferred, memoryStorage, mount, settle, stubModule } from "./helpers.reactHarness.js";

let report, upload;
globalThis.localStorage = memoryStorage();
stubModule("services/api.js", {
  buildApiUrl: (path) => path,
  apiRequest: async (path) => {
    const id = Number(path.match(/campaigns\/(\d+)$/)?.[1]);
    if (id) return { campaign: { id, name: `Đợt ${id}`, amount_per_member: "100000.00" } };
    if (/report-payment|income/.test(path)) { report = deferred(); return report.promise; }
    return { campaigns: [], transactions: [] };
  },
});
stubModule("api/mediaUpload.js", { uploadImage: () => { upload = deferred(); return upload.promise; } });
stubModule("shared/utils/toast.js", { notify() {} });
const { default: useMemberFund } = await import("../src/features/fund/hooks/useMemberFund.js");
const event = { preventDefault() {} };

async function openPay(view, id) { await view.result.openPayModal({ id }); }

test("đóng hộp trong lúc chờ 2,5 giây rồi mở đợt khác: hộp mới không bị đóng, không hiện lời cảm ơn cũ", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const view = mount(() => useMemberFund());
  await openPay(view, 1);
  view.result.handleSubmit(event);
  report.resolve({});
  await settle();
  assert.match(view.result.successMsg, /reportSuccess/);
  view.result.closePayModal();
  await openPay(view, 2);
  assert.equal(view.result.successMsg, "");
  t.mock.timers.tick(3000);
  assert.equal(view.result.selectedCampaign.campaign.id, 2);
});

test("để yên thì hộp tự đóng sau 2,5 giây", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const view = mount(() => useMemberFund());
  await openPay(view, 1);
  view.result.handleSubmit(event);
  report.resolve({});
  await settle();
  t.mock.timers.tick(2500);
  assert.equal(view.result.selectedCampaign, null);
});

test("phản hồi gửi báo cáo và ảnh bill của đợt trước không ghi vào đợt vừa mở", async () => {
  const view = mount(() => useMemberFund());
  await openPay(view, 1);
  view.result.handleUploadBill({ target: { files: [{}], value: "x" } });
  view.result.closePayModal();
  await openPay(view, 2);
  upload.resolve({ mediaId: 9 });
  await settle();
  assert.equal(view.result.formData.evidence_media_id, null);
  assert.equal(view.result.uploading, false);
});

test("đóng góp tự nguyện: gửi xong thì form trống, đóng rồi mở lại không bị đóng theo", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const view = mount(() => useMemberFund());
  view.result.setShowGeneralForm(true);
  view.result.setGeneralData({ amount: "50000", note: "hương hoa", method: "Tiền mặt" });
  view.result.handleGeneralSubmit(event);
  report.resolve({});
  await settle();
  view.result.setShowGeneralForm(false);
  view.result.setShowGeneralForm(true);
  t.mock.timers.tick(3000);
  assert.equal(view.result.showGeneralForm, true);
  assert.equal(view.result.generalSuccess, "");
  assert.equal(view.result.generalData.amount, "");
});
