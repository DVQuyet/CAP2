const crypto = require('crypto');

function normalizeAmount(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function isValidWebhookSecret(configuredSecret, receivedSecret) {
  if (!configuredSecret || !receivedSecret) return false;
  const expected = Buffer.from(String(configuredSecret));
  const received = Buffer.from(String(receivedSecret));
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

function getSepayQrUrl({ amount, orderCode }) {
  const bankBin = process.env.SEPAY_BANK_BIN;
  const bankAccount = process.env.SEPAY_BANK_ACCOUNT;
  const accountName = process.env.SEPAY_ACCOUNT_NAME || '';
  const template = process.env.SEPAY_QR_TEMPLATE || 'compact2';

  if (!bankBin || !bankAccount) {
    return null;
  }

  const params = new URLSearchParams({
    amount: String(amount),
    addInfo: orderCode,
    accountName,
  });

  return `https://img.vietqr.io/image/${bankBin}-${bankAccount}-${template}.png?${params.toString()}`;
}

function extractSepayContent(payload = {}) {
  return String(
    payload.content ||
      payload.description ||
      payload.transferContent ||
      payload.transaction_content ||
      payload.reference ||
      ''
  );
}

function extractSepayAmount(payload = {}) {
  return normalizeAmount(
    payload.transferAmount ||
      payload.amount ||
      payload.money ||
      payload.creditAmount ||
      payload.transaction_amount ||
      0
  );
}

// SePay gửi 'in' (tiền vào) hoặc 'out' (tiền ra). Thiếu trường thì coi là tiền vào, như khi đối soát giao dịch.
function getTransferType(payload = {}) {
  return String(payload.transferType || payload.transfer_type || 'in').trim().toLowerCase();
}

function getWebhookSecret(headers, payload = {}) {
  const authorization = String(headers['authorization'] || '').trim();

  if (/^Bearer\s+/i.test(authorization)) {
    return authorization.replace(/^Bearer\s+/i, '').trim();
  }

  if (/^Apikey\s+/i.test(authorization)) {
    return authorization.replace(/^Apikey\s+/i, '').trim();
  }

  return String(
    headers['x-sepay-secret'] ||
      authorization ||
      payload.secret ||
      payload.apiKey ||
      ''
  ).trim();
}

// Bỏ mọi trường mang tên khóa bí mật (kể cả lồng bên trong) trước khi lưu nội dung webhook để đối soát.
const SECRET_FIELD = /secret|token|authorization|password|api[\s_-]*key/i;
function removeSecretFields(value) {
  if (Array.isArray(value)) return value.map(removeSecretFields);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([field]) => !SECRET_FIELD.test(field))
      .map(([field, content]) => [field, removeSecretFields(content)])
  );
}

function getSepayApiToken() {
  return (
    process.env.SEPAY_API_TOKEN ||
    process.env.SEPAY_USER_API_TOKEN ||
    process.env.SEPAY_BEARER_TOKEN ||
    ''
  ).trim();
}

function normalizeTransactionContent(transaction = {}) {
  return String(
    transaction.transaction_content ||
      transaction.content ||
      transaction.description ||
      transaction.reference_number ||
      transaction.referenceCode ||
      transaction.code ||
      ''
  );
}

function getTransactionAmountIn(transaction = {}) {
  return normalizeAmount(
    transaction.amount_in ||
      transaction.transferAmount ||
      transaction.amount ||
      transaction.creditAmount ||
      0
  );
}

function transactionMatchesPayment(transaction = {}, payment = {}) {
  const orderCode = String(payment.order_code || '').trim();
  const content = normalizeTransactionContent(transaction);
  const reference = String(transaction.reference_number || transaction.referenceCode || '').trim();
  const code = String(transaction.code || '').trim();
  const transferType = String(transaction.transfer_type || transaction.transferType || 'in').toLowerCase();

  return (
    orderCode &&
    (content.includes(orderCode) || reference.includes(orderCode) || code.includes(orderCode)) &&
    transferType !== 'out' &&
    getTransactionAmountIn(transaction) === Number(payment.amount_vnd || 0)
  );
}

// Người dùng đang chờ màn hình thanh toán: SePay không trả lời trong hạn này thì dùng trạng thái đang có.
const SEPAY_TIMEOUT_MS = 8000;

// null khi không nối được, quá hạn hoặc trả về nội dung không đọc được.
async function requestSepay(url, apiToken) {
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiToken}`,
      },
      signal: AbortSignal.timeout(SEPAY_TIMEOUT_MS),
    });
    if (!response.ok) return { response, data: {} };
    return { response, data: await response.json() };
  } catch (error) {
    console.error('Không đối soát được với SePay:', error.name, error.cause?.code || '');
    return null;
  }
}

async function fetchSepayTransactionForPayment(payment = {}) {
  const apiToken = getSepayApiToken();

  if (!apiToken) {
    return {
      checked: false,
      reason: 'missing_api_token',
    };
  }

  if (typeof fetch !== 'function') {
    return {
      checked: false,
      reason: 'fetch_unavailable',
    };
  }

  const url = new URL('https://userapi.sepay.vn/v2/transactions');
  url.searchParams.set('q', payment.order_code);
  url.searchParams.set('transfer_type', 'in');
  url.searchParams.set('amount_in_min', String(payment.amount_vnd || 0));
  url.searchParams.set('amount_in_max', String(payment.amount_vnd || 0));
  url.searchParams.set('per_page', '20');

  const result = await requestSepay(url, apiToken);
  // Cùng mã lý do với lỗi API để giao diện hiện sẵn câu "chưa đối soát được".
  if (!result) return { checked: false, reason: 'api_error' };
  const { response, data } = result;

  if (!response.ok) {
    return {
      checked: true,
      reason: 'api_error',
      status: response.status,
    };
  }

  const transactions = Array.isArray(data.data)
    ? data.data
    : Array.isArray(data.transactions)
      ? data.transactions
      : [];
  const matchedTransaction = transactions.find((transaction) => transactionMatchesPayment(transaction, payment));

  return {
    checked: true,
    transaction: matchedTransaction || null,
    transaction_count: transactions.length,
  };
}

module.exports = {
  isValidWebhookSecret,
  getSepayQrUrl,
  extractSepayContent,
  extractSepayAmount,
  getTransferType,
  getWebhookSecret,
  removeSecretFields,
  normalizeTransactionContent,
  getTransactionAmountIn,
  fetchSepayTransactionForPayment,
};
