// Logic thuần của trang quỹ dòng họ (ClanFundPage): chuẩn hóa thành viên, tổng/thống kê,
// lọc đợt thu, định dạng tiền và dựng payload. Tách nguyên văn từ ClanFundPage.jsx; KHÔNG đổi hành vi.
// Chỉ import module có đuôi .js để Node tự nạp được khi test.
import { pad2, vietnamDateToIso } from "../../../shared/utils/dateFormat.js";

export const getCurrentUserFromStorage = (storage = globalThis.localStorage) => {
  const keys = ["user", "currentUser", "account", "authUser", "profile"];

  for (const key of keys) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;

      const parsed = JSON.parse(raw);

      if (parsed?.user) return parsed.user;
      if (parsed?.account) return parsed.account;

      return parsed;
    } catch {
      // Bỏ qua key không phải JSON
    }
  }

  return null;
};

export function findMemberArray(data) {
  if (Array.isArray(data)) return data;

  if (!data || typeof data !== "object") return [];

  const directKeys = [
    "members",
    "people",
    "persons",
    "users",
    "data",
    "rows",
    "result",
    "items",
    "list"
  ];

  for (const key of directKeys) {
    if (Array.isArray(data[key])) return data[key];
  }

  for (const key of directKeys) {
    if (data[key] && typeof data[key] === "object") {
      const nested = findMemberArray(data[key]);
      if (nested.length) return nested;
    }
  }

  for (const value of Object.values(data)) {
    if (Array.isArray(value)) {
      const looksLikeMembers = value.some((item) => {
        if (!item || typeof item !== "object") return false;

        return (
          item.id ||
          item.person_id ||
          item.people_id ||
          item.member_id ||
          item.display_name ||
          item.full_name ||
          item.name ||
          item.person_name
        );
      });

      if (looksLikeMembers) return value;
    }

    if (value && typeof value === "object") {
      const nested = findMemberArray(value);
      if (nested.length) return nested;
    }
  }

  return [];
}

export const normalizeMembers = (rawData, t) => {
  const rawMembers = findMemberArray(rawData);

  return rawMembers
    .map((m) => {
      const id =
        m.person_id ??
        m.people_id ??
        m.member_id ??
        m.id ??
        m.account_person_id;

      return {
        ...m,
        id,
        display_name:
          m.display_name ||
          m.full_name ||
          m.name ||
          m.person_name ||
          m.member_name ||
          m.username ||
          m.email ||
          (id ? t("fund.placeholders.memberId", { id }) : t("fund.placeholders.member"))
      };
    })
    .filter((m) => m.id);
};

export const findManagerPersonId = (currentUser, members) => {
  return (
    currentUser?.person_id ||
    currentUser?.person?.id ||
    members.find((m) => String(m.account_id) === String(currentUser?.id))?.id ||
    ""
  );
};

export const initialCampaignForm = (now = new Date()) => ({
  name: "",
  description: "",
  target_goal: "",
  year: now.getFullYear(),
  amount_per_member: "",
  deadline: "",
  contribution_unit_definition: "males_only",
  bank_name: "",
  bank_account: "",
  bank_owner: "",
  qr_code_media_id: null
});

export const initialGeneralTx = (now = new Date()) => ({
  type: "expense",
  amount: "",
  note: "",
  purpose_note: "",
  method: "Tiền mặt",
  date: `${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()}`,
  category: "Khác",
  person_id: "",
  recipient_person_id: "",
  paid_to_manager: false,
  campaign_id: ""
});

export const initialApprovalData = () => ({
  transaction_id: null,
  status: "approved",
  manager_note: "",
  evidence_media_id: null,
  person_name: "",
  amount: 0
});

export const translateCategory = (cat, t) => {
  if (cat === "Khác") return t("common.other");
  if (cat === "Sự kiện") return t("common.event");
  if (cat === "Khuyến học") return t("fund.modal.cashExpense.categories.study");
  if (cat === "Thăm hỏi") return t("fund.modal.cashExpense.categories.visit");
  if (cat === "Vận hành") return t("fund.modal.cashExpense.categories.ops");
  return cat;
};

export const translateMethod = (m, t) => {
  if (m === "Tiền mặt") return t("fund.methods.cash");
  if (m === "Chuyển khoản") return t("fund.methods.transfer");
  return m;
};

export const formatMoneyInput = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  return new Intl.NumberFormat("vi-VN").format(Number(digits));
};

// Bỏ dấu tách nghìn; phần lẻ kiểu "300000.00" giữ nguyên nghĩa.
export const moneyToNumber = (value) => Number(String(value ?? "").replace(/[.,](?=\d{3}(?!\d))/g, "")) || 0;

// Số tiền DECIMAL máy chủ trả ("300000.00") thành chuỗi số nguyên cho ô nhập; API chỉ nhận số nguyên. Chưa đặt mức thì để trống.
export const amountInputValue = (value) => {
  const amount = Math.round(Number(value) || 0);
  return amount > 0 ? String(amount) : "";
};

export const formatCurrency = (amount) => {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND"
  }).format(amount || 0);
};

// Tổng thu/chi chỉ tính giao dịch đã duyệt; sổ chính chỉ hiện giao dịch đã duyệt; chờ duyệt tách riêng.
export const summarizeFund = (transactions, campaigns) => {
  const totalIncome = transactions
    .filter((tx) => tx.type === "income" && tx.status === "approved")
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  const totalExpense = transactions
    .filter((tx) => tx.type === "expense" && tx.status === "approved")
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  return {
    totalIncome,
    totalExpense,
    currentBalance: totalIncome - totalExpense,
    pendingTransactions: transactions.filter((tx) => tx.status === "pending"),
    mainLedgerTransactions: transactions.filter((tx) => tx.status === "approved"),
    activeCampaignCount: campaigns.filter((c) => c.status === "open").length
  };
};

export const filterCampaigns = (campaigns, filterYear, filterMonth) =>
  campaigns.filter((c) => {
    const matchYear = !filterYear || String(c.year) === String(filterYear);
    let matchMonth = true;
    if (filterMonth) {
      // Extract month from deadline if available
      const month = c.deadline ? new Date(c.deadline).getMonth() + 1 : null;
      matchMonth = String(month) === String(filterMonth);
    }
    return matchYear && matchMonth;
  });

export const campaignYears = (campaigns, currentYear = new Date().getFullYear()) =>
  [...new Set([...campaigns.map((c) => Number(c.year)).filter(Boolean), currentYear])].sort((a, b) => b - a);

// ── Payload gửi API ──
export const buildCampaignPayload = (formData) => ({
  ...formData,
  amount_per_member: moneyToNumber(formData.amount_per_member),
  target_goal: moneyToNumber(formData.target_goal),
  deadline: vietnamDateToIso(formData.deadline) || null
});

export const buildCampaignUpdates = (updates) => {
  const cleanUpdates = { ...updates };

  if (cleanUpdates.amount_per_member !== undefined) {
    cleanUpdates.amount_per_member = moneyToNumber(cleanUpdates.amount_per_member);
  }
  return cleanUpdates;
};

export const buildApprovePayload = (approvalData) => ({
  transaction_id: approvalData.transaction_id,
  status: approvalData.status,
  manager_note: approvalData.manager_note
});

export const buildExpensePayload = (generalTx) => ({
  ...generalTx,
  amount: moneyToNumber(generalTx.amount),
  note: generalTx.note,
  recipient_note: generalTx.purpose_note,
  date: vietnamDateToIso(generalTx.date) || null,
  person_id: null,
  recipient_person_id: generalTx.recipient_person_id || null,
  paid_to_manager: generalTx.paid_to_manager,
  campaign_id: generalTx.campaign_id || null
});
