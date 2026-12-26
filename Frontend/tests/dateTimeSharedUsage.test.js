import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { formatDateTime } from "../src/shared/utils/dateFormat.js";

const FILES = [
  "features/invitations/pages/InvitationPage.jsx",
  "features/tree/components/FamilyTreeEditorParts/ArchivedMembersDialog.jsx",
  "features/tree/components/FamilyTreeEditorParts/GenealogyAuditDialog.jsx",
];
const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("ba chỗ hiện ngày giờ dùng formatDateTime chung, không tự gọi toLocaleString trên Date", () => {
  for (const path of FILES) {
    const source = read(path);
    assert.doesNotMatch(source, /new Date\([^)]*\)\s*\.toLocaleString\(/, path);
    assert.match(source, /import \{[^}]*\bformatDateTime\b[^}]*\} from "[./]+\/shared\/utils\/dateFormat(\.js)?";/, path);
    assert.match(source, /formatDateTime\([^)]+, (i18n|\{ language \})\)/, path);
  }
});

test("nhánh dự phòng khi thiếu ngày vẫn giữ nguyên", () => {
  assert.match(read(FILES[0]), /invite\.expires_at \? formatDateTime\(invite\.expires_at, i18n\) : "-"/);
  assert.match(read(FILES[1]), /item\.archived_at \? formatDateTime\(item\.archived_at, \{ language \}\) : t\("tree\.archive\.unknownDate"\)/);
  assert.match(read(FILES[2]), /item\.created_at \? formatDateTime\(item\.created_at, \{ language \}\) : ""/);
});

test("formatDateTime: tiếng Việt ngày trước tháng, tiếng Anh tháng trước ngày, không giây, không AM/PM", () => {
  const moment = new Date(2026, 11, 26, 9, 5);
  assert.equal(formatDateTime(moment, { language: "vi" }), "26/12/2026 09:05");
  assert.equal(formatDateTime(moment, { language: "en" }), "12/26/2026 09:05");
  assert.equal(formatDateTime(new Date(2026, 0, 3, 21, 40, 59), { language: "vi" }), "03/01/2026 21:40");
  assert.equal(formatDateTime("", { language: "vi" }), "");
});
