// Trang người trùng: admin xem dòng họ nào thì "tải thêm" và "không trùng" phải gửi đúng dòng họ đó.
import test from "node:test";
import assert from "node:assert/strict";
import { find, mount, settle, stubModule } from "./helpers.reactHarness.js";

const calls = [];
let search = "";
const pair = (a, b) => ({ key: `${a}-${b}`, a: { id: a, name: `Người ${a}` }, b: { id: b, name: `Người ${b}` }, score: 90, confidence: "high", reasons: [] });
stubModule("react-router-dom", { Link: () => null, useSearchParams: () => [new URLSearchParams(search)] });
stubModule("services/api.js", {
  apiRequest: async (url, options = {}) => {
    calls.push(options.body ? [url, JSON.parse(options.body)] : [url]);
    return options.body ? { success: true } : { clan_id: 7, total: 3, pairs: [pair(1, 2)] };
  },
  buildApiUrl: (path) => path, API_BASE_URL: "",
});
stubModule("shared/components/confirmContext.js", { useConfirm: () => async () => true });
const { default: DuplicatesPage } = await import("../src/features/duplicates/pages/DuplicatesPage.jsx");

async function openPage(query) {
  calls.length = 0;
  search = query;
  const page = mount(() => DuplicatesPage());
  await settle();
  return page;
}

test("bấm không trùng và tải thêm gửi clan_id máy chủ đã trả", async () => {
  const page = await openPage("");
  assert.doesNotMatch(calls[0][0], /clan_id/);
  await find(page.result, (node) => /dup-more/.test(node.props.className)).props.onClick();
  assert.match(calls[1][0], /offset=1&clan_id=7$/);
  await find(page.result, (node) => node.props.onDismiss).props.onDismiss(pair(1, 2));
  assert.deepEqual(calls[2][1], { person_a_id: 1, person_b_id: 2, clan_id: 7 });
});

test("mở kèm ?clan_id thì tải đúng dòng họ đó", async () => {
  await openPage("clan_id=7");
  assert.match(calls[0][0], /clan_id=7$/);
});
