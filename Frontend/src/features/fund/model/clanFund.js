export const campaignCompletionRate = (c) =>
  (c.collected_amount / (c.target_amount || 1)) * 100;

export const campaignProgressWidth = (c) =>
  `${Math.min(campaignCompletionRate(c), 100)}%`;

export const approvalForTransaction = (tx, status) => ({
  transaction_id: tx.id,
  status,
  manager_note: "",
  evidence_media_id: tx.evidence_media_id,
  person_name: tx.person_name,
  amount: tx.amount
});

// API duyệt chỉ nhận khoản thu; gửi id khoản chi sang đó sẽ duyệt nhầm khoản thu trùng id.
// Giao dịch trong một đợt thu không kèm type vì đều là khoản thu.
export const canReviewTransaction = (tx) => tx.status === "pending" && tx.type !== "expense";
