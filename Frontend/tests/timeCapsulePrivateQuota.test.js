import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { privateQuotaError, quotaNumbers } from "../src/features/time-capsule/model/privateQuota.js";

const MB = 1024 * 1024;
const quota = { used_files: 10, used_bytes: 19.46 * MB, max_files: 10, max_bytes: 20 * MB };
const t = (key, values) => `${key}:${JSON.stringify(values || {})}`;

test("mức dùng kỷ niệm riêng tư đổi byte sang MB một chữ số lẻ; thiếu dữ liệu trả null", () => {
  assert.deepEqual(quotaNumbers(quota), { files: 10, maxFiles: 10, mb: 19.5, maxMb: 20 });
  assert.deepEqual(quotaNumbers({ max_files: 10, max_bytes: 20 * MB }), { files: 0, maxFiles: 10, mb: 0, maxMb: 20 });
  assert.equal(quotaNumbers(null), null);
  assert.equal(quotaNumbers({}), null);
});

test("lỗi PRIVATE_MEMORY_QUOTA ra câu báo kèm số đã dùng/giới hạn; lỗi khác để nơi gọi xử lý", () => {
  const error = Object.assign(new Error("x"), { code: "PRIVATE_MEMORY_QUOTA", data: { quota } });
  assert.equal(privateQuotaError(error, t), 'timeCapsule.privateQuota.exceeded:{"files":10,"maxFiles":10,"mb":19.5,"maxMb":20}');
  assert.equal(privateQuotaError(Object.assign(new Error("x"), { code: "PRIVATE_MEMORY_QUOTA" }), t), "timeCapsule.privateQuota.exceededShort:{}");
  assert.equal(privateQuotaError(Object.assign(new Error("x"), { code: "OTHER" }), t), "");
  assert.equal(privateQuotaError(null, t), "");
});

test("câu báo hạn mức có đủ ở vi và en, cùng các biến", () => {
  for (const lang of ["vi", "en"]) {
    const { timeCapsule } = JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), "utf8"));
    const texts = timeCapsule.privateQuota;
    assert.deepEqual(Object.keys(texts).sort(), ["exceeded", "exceededShort", "note", "usage"], lang);
    for (const key of ["exceeded", "usage"]) {
      for (const name of ["files", "maxFiles", "mb", "maxMb"]) assert.ok(texts[key].includes(`{{${name}}}`), `${lang}.${key}.${name}`);
    }
  }
});

test("trang quản lý: mức dùng từng thành viên đổi sang MB và đánh dấu người đã chạm giới hạn", async () => {
  const { privateUsageRows } = await import("../src/features/manager/model/privateMemoryUsage.js");
  const rows = privateUsageRows({
    limits: { max_files: 10, max_bytes: 20 * MB },
    members: [
      { account_id: 12, display_name: "Người Mười Hai", files: 10, bytes: 4 * MB },
      { account_id: 13, display_name: null, files: 2, bytes: 1.26 * MB },
    ],
  });
  assert.deepEqual(rows, [
    { id: 12, name: "Người Mười Hai", files: 10, maxFiles: 10, mb: 4, maxMb: 20, full: true },
    { id: 13, name: "", files: 2, maxFiles: 10, mb: 1.3, maxMb: 20, full: false },
  ]);
  assert.deepEqual(privateUsageRows(null), []);
  for (const lang of ["vi", "en"]) {
    const { manager } = JSON.parse(readFileSync(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url), "utf8"));
    assert.deepEqual(Object.keys(manager.pending.privateUsage).sort(), ["description", "empty", "row", "title", "unnamed"], lang);
  }
});
