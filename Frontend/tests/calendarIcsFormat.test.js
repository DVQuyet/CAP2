import test from "node:test";
import assert from "node:assert/strict";
import { joinIcsLines, toIcsDate, toIcsUtc } from "../src/features/calendar/model/icsFormat.js";

test("đúng 75 byte không gập, kết thúc từng dòng kể cả dòng cuối bằng CRLF", () => {
  const full = "A".repeat(75);
  assert.equal(joinIcsLines([full, "END:VCALENDAR"]), full + "\r\nEND:VCALENDAR\r\n");
});

test("gập trước ký tự đa byte và tính cả dấu cách đầu dòng nối", () => {
  const line = "A".repeat(74) + "ỗ".repeat(25) + "🙏";
  const folded = joinIcsLines([line]);
  const parts = folded.slice(0, -2).split("\r\n");
  assert.equal(parts[0], "A".repeat(74));
  assert.ok(parts.slice(1).every((part) => part.startsWith(" ")));
  assert.ok(parts.every((part) => Buffer.byteLength(part, "utf8") <= 75));
  assert.equal(folded.replaceAll("\r\n ", ""), line + "\r\n");
});

test("ngày cả ngày không đổi múi giờ, mốc UTC có thể lùi sang ngày trước", () => {
  assert.equal(toIcsDate("2026-02-17"), "20260217");
  assert.equal(toIcsUtc(new Date("2026-02-17T00:00:00+07:00")), "20260216T170000Z");
});
