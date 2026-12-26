// Đường từ chối giao dịch quỹ: danh sách chờ duyệt và sổ đợt thu phải có nút Từ chối, hộp xác nhận nói đúng việc đang làm.
import test from "node:test";
import assert from "node:assert/strict";
import { find, findAll, translate } from "./helpers.reactHarness.js";

const { default: PendingTransactionsModal } = await import("../src/features/fund/components/PendingTransactionsModal.jsx");
const { default: FundReviewButtons } = await import("../src/features/fund/components/FundReviewButtons.jsx");
const { default: FundApprovalModal } = await import("../src/features/fund/components/FundApprovalModal.jsx");

const texts = (node) => findAll(node, () => true).flatMap((item) => item.props.children).filter((child) => typeof child === "string");

test("Bấm Từ chối mở hộp xác nhận với trạng thái rejected và không mở chi tiết của dòng", () => {
  const calls = [];
  const tree = FundReviewButtons({
    t: translate, tx: { id: 9, amount: "1000.00", person_name: "An" }, approveLabel: "duyệt",
    setApprovalData: (data) => calls.push(data), setShowApprovalModal: (open) => calls.push(open),
  });
  const reject = findAll(tree, (node) => node.type === "button")[1];
  reject.props.onClick({ stopPropagation: () => calls.push("stop") });
  assert.equal(calls[0], "stop");
  assert.equal(calls[1].transaction_id, 9);
  assert.equal(calls[1].status, "rejected");
  assert.equal(calls[2], true);
});

test("Danh sách chờ duyệt: khoản thu có nút, khoản chi thì không; bấm dòng mở chi tiết", () => {
  const opened = [];
  const income = { id: 1, type: "income", status: "pending", amount: 1 };
  const expense = { id: 1, type: "expense", status: "pending", amount: 1 };
  const tree = PendingTransactionsModal({ t: translate, pendingTransactions: [income, expense], setSelectedTransaction: (tx) => opened.push(tx) });
  const buttons = findAll(tree, (node) => node.type === FundReviewButtons);
  assert.deepEqual(buttons.map((node) => node.props.tx), [income]);
  find(tree, (node) => node.type === "tr" && node.props.onClick).props.onClick();
  assert.deepEqual(opened, [income]);
});

test("Hộp xác nhận đổi tiêu đề và nút theo việc duyệt hay từ chối", () => {
  const render = (status) => texts(FundApprovalModal({ t: translate, approvalData: { status, amount: 1, manager_note: "" } }));
  assert.ok(render("rejected").includes("fund.modal.approval.confirmReject"));
  assert.ok(render("rejected").includes("fund.modal.approval.rejectTitle"));
  assert.ok(render("approved").includes("fund.modal.approval.confirm"));
});
