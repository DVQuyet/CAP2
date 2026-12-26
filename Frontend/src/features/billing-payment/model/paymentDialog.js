export function getPaymentPayload(isAdmin, clanId, plan, periodQuantity) {
  return isAdmin
    ? {
        clan_id: clanId,
        plan_code: plan.code,
        period_quantity: periodQuantity,
      }
    : {
        plan_code: plan.code,
        period_quantity: periodQuantity,
      };
}

export function getNewPaymentDialog(result, plan, periodQuantity, getPlanPeriodUnit) {
  return {
    plan,
    orderCode: result.order_code,
    amountVnd: result.amount_vnd,
    transferContent: result.transfer_content,
    qrUrl: result.qr_url,
    bankBin: result.bank_bin,
    bankAccount: result.bank_account,
    accountName: result.account_name,
    status: "pending",
    periodQuantity: result.period_quantity || periodQuantity,
    periodUnit: result.period_unit || getPlanPeriodUnit(plan),
    periodMonths: result.period_months,
  };
}

export function getSelectedPaymentDialog(payment, t, getPlanPeriodUnit) {
  return {
    plan: {
      name: payment.plan_name || payment.plan_code || t("billingPayment.history.unknown"),
      code: payment.plan_code,
      billing_cycle: payment.billing_cycle, // để ghi đúng đơn vị kỳ: tháng, năm, trọn đời
    },
    orderCode: payment.order_code,
    amountVnd: payment.amount_vnd,
    transferContent:
      payment.transfer_content || `Thanh toan ${payment.order_code}`,
    qrUrl: payment.qr_url,
    bankBin: payment.bank_bin,
    bankAccount: payment.bank_account,
    accountName: payment.account_name,
    status: payment.status || "pending",
    periodQuantity: payment.period_quantity || 1,
    periodUnit: payment.period_unit || getPlanPeriodUnit(payment),
    periodMonths: payment.period_months,
  };
}
