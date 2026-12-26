import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeClansResponse, resolveClanIdFromResponse,
} from "../src/features/billing-payment/model/clanResolve.js";

test("ưu tiên id dòng họ trực tiếp hơn id suy từ người đầu tiên của cùng phản hồi", () => {
  const response = { data: { clan: { id: 5 }, people: [{ clan_id: 8 }] } };
  assert.equal(resolveClanIdFromResponse(response), 5);
  assert.equal(resolveClanIdFromResponse({ stats: { clanId: 5 }, people: [{ clan_id: 8 }] }), 5);
});

test("bỏ qua phản hồi rỗng và dừng ở phản hồi đầu tiên có dòng họ", () => {
  assert.equal(resolveClanIdFromResponse(null, { people: [] }, { tree: { people: [{ clan_id: 5 }] } }, { clan_id: 8 }), 5);
  assert.equal(resolveClanIdFromResponse(undefined, {}, { data: { people: [] } }), null);
});

test("chấp nhận các lớp bọc danh sách, không coi một đối tượng đơn là danh sách", () => {
  const clans = [{ id: 5 }, { id: 8 }];
  for (const input of [clans, { clans }, { data: { clans } }]) {
    assert.deepEqual(normalizeClansResponse(input), clans);
  }
  assert.deepEqual(normalizeClansResponse({ clans: clans[0] }), []);
  assert.deepEqual(normalizeClansResponse(null), []);
});
