export function reconciliationMessageKey(reason) {
  if (reason === "ambiguous_transfer") return "feedback.ambiguousTransfer";
  if (reason === "api_error") return "billingPayment.messages.reconcileError";
  if (reason === "missing_api_token") return "billingPayment.messages.missingApiToken";
  return "billingPayment.messages.payNotConfirmed";
}
