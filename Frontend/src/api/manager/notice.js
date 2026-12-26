import i18n from "../../i18n/i18n";

const centeredNoticeStyles = `
    .genealogy-notice-overlay {
      position: fixed;
      inset: 0;
      z-index: var(--z-confirm);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: rgba(15, 23, 42, 0.48);
      backdrop-filter: blur(2px);
    }
    .genealogy-notice-card {
      width: min(520px, 100%);
      background: #ffffff;
      color: #111827;
      border-radius: 18px;
      box-shadow: 0 22px 70px rgba(15, 23, 42, 0.35);
      padding: 24px;
      text-align: center;
      font-family: inherit;
      animation: genealogyNoticePop 160ms ease-out;
    }
    .genealogy-notice-icon {
      width: 46px;
      height: 46px;
      margin: 0 auto 12px;
      border-radius: 999px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      font-weight: 800;
      background: #fee2e2;
      color: #dc2626;
    }
    .genealogy-notice-card.is-warning .genealogy-notice-icon {
      background: #fef3c7;
      color: #d97706;
    }
    .genealogy-notice-title {
      margin: 0 0 10px;
      font-size: 20px;
      font-weight: 800;
    }
    .genealogy-notice-message {
      margin: 0;
      font-size: 15px;
      line-height: 1.55;
      white-space: pre-line;
    }
    .genealogy-notice-actions {
      display: flex;
      justify-content: center;
      gap: 12px;
      margin-top: 22px;
      flex-wrap: wrap;
    }
    .genealogy-notice-btn {
      border: 0;
      border-radius: 999px;
      padding: 10px 22px;
      font-weight: 700;
      cursor: pointer;
      background: #e5e7eb;
      color: #111827;
    }
    .genealogy-notice-btn.primary {
      background: #2563eb;
      color: #ffffff;
    }
    .genealogy-notice-btn.danger {
      background: #dc2626;
      color: #ffffff;
    }
    .genealogy-notice-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .genealogy-notice-reason {
      display: grid;
      gap: 8px;
      margin-top: 16px;
      text-align: left;
      font-size: 13px;
      font-weight: 700;
    }
    .genealogy-notice-reason textarea,
    .genealogy-notice-reason select {
      width: 100%;
      box-sizing: border-box;
      border: 1px solid #d1d5db;
      border-radius: 10px;
      padding: 8px 10px;
      font: inherit;
      font-weight: 400;
    }
    @keyframes genealogyNoticePop {
      from { transform: translateY(8px) scale(0.98); opacity: 0; }
      to { transform: translateY(0) scale(1); opacity: 1; }
    }
  `;

const ensureCenteredNoticeStyles = () => {
  if (typeof document === "undefined" || document.getElementById("genealogy-centered-notice-style")) return;
  const style = document.createElement("style");
  style.id = "genealogy-centered-notice-style";
  style.textContent = centeredNoticeStyles;
  document.head.appendChild(style);
};

const createNoticeCard = (type, title, message) => {
  const card = document.createElement("div");
  card.addEventListener("mousedown", (event) => event.stopPropagation());
  card.className = `genealogy-notice-card ${type === "warning" ? "is-warning" : "is-error"}`;

  const icon = document.createElement("div");
  icon.className = "genealogy-notice-icon";
  icon.textContent = type === "warning" ? "!" : "×";

  const titleEl = document.createElement("h3");
  titleEl.className = "genealogy-notice-title";
  titleEl.textContent = title;

  const messageEl = document.createElement("p");
  messageEl.className = "genealogy-notice-message";
  messageEl.textContent = message || i18n.t("apiErrors.generic");

  const actions = document.createElement("div");
  actions.className = "genealogy-notice-actions";
  return { card, icon, titleEl, messageEl, actions };
};

const appendReasonFields = (card, okBtn) => {
  const reasonBox = document.createElement("div");
  reasonBox.className = "genealogy-notice-reason";
  const sourceLabel = document.createElement("label");
  sourceLabel.textContent = i18n.t("relationNotice.source");
  const sourceSelect = document.createElement("select");
  [
    ["paper_genealogy", i18n.t("relationNotice.sources.paperGenealogy")],
    ["document", i18n.t("relationNotice.sources.document")],
    ["oral", i18n.t("relationNotice.sources.oral")],
    ["direct", i18n.t("relationNotice.sources.direct")],
    ["unknown", i18n.t("relationNotice.sources.unknown")],
  ].forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    sourceSelect.append(option);
  });
  sourceLabel.append(sourceSelect);
  const noteLabel = document.createElement("label");
  noteLabel.textContent = i18n.t("relationNotice.sourceNote");
  const sourceNoteInput = document.createElement("input");
  sourceNoteInput.type = "text";
  sourceNoteInput.style.cssText = "width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:10px;padding:8px 10px;font:inherit;font-weight:400";
  noteLabel.append(sourceNoteInput);
  const reasonLabel = document.createElement("label");
  reasonLabel.textContent = i18n.t("relationNotice.reason");
  const reasonInput = document.createElement("textarea");
  reasonInput.rows = 3;
  reasonInput.placeholder = i18n.t("relationNotice.reasonPlaceholder");
  reasonLabel.append(reasonInput);
  reasonBox.append(sourceLabel, noteLabel, reasonLabel);
  card.append(reasonBox);
  okBtn.disabled = true;
  reasonInput.addEventListener("input", () => {
    okBtn.disabled = !reasonInput.value.trim();
  });
  setTimeout(() => reasonInput.focus(), 0);
  return { reasonInput, sourceSelect, sourceNoteInput };
};

const appendConfirmButtons = (card, actions, close, confirmLabel, withReason) => {
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "genealogy-notice-btn";
  cancelBtn.textContent = i18n.t("common.cancel");
  cancelBtn.onclick = () => close(false);

  const okBtn = document.createElement("button");
  okBtn.type = "button";
  okBtn.className = "genealogy-notice-btn primary";
  okBtn.textContent = confirmLabel;
  okBtn.onclick = () => close(true);

  let fields;
  if (withReason) {
    fields = appendReasonFields(card, okBtn);
  } else {
    setTimeout(() => okBtn.focus(), 0);
  }

  actions.append(cancelBtn, okBtn);
  return fields;
};

// withReason: bắt buộc nhập lý do/nguồn trước khi xác nhận (quan hệ trái quy định nhưng là dữ liệu lịch sử).
// Khi withReason, kết quả là { ok, reason, sourceType, sourceNote } thay vì true/false.
export const showCenteredGenealogyNotice = ({
  message,
  title = i18n.t("relationNotice.defaultTitle"),
  type = "error",
  confirm = false,
  withReason = false,
  confirmLabel = i18n.t("relationNotice.saveHistorical"),
}) => {
  if (typeof document === "undefined") {
    return Promise.resolve(false);
  }
  ensureCenteredNoticeStyles();

  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "genealogy-notice-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.addEventListener("mousedown", (event) => {
      if (event.target === overlay) close(false);
    });

    const { card, icon, titleEl, messageEl, actions } = createNoticeCard(type, title, message);

    let reasonInput = null;
    let sourceSelect = null;
    let sourceNoteInput = null;
    const close = (value) => {
      document.removeEventListener("keydown", onKeyDown);
      overlay.remove();
      if (!withReason) {
        resolve(value);
        return;
      }
      resolve({
        ok: Boolean(value),
        reason: reasonInput?.value?.trim() || "",
        sourceType: sourceSelect?.value || "",
        sourceNote: sourceNoteInput?.value?.trim() || "",
      });
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") close(false);
      if (!confirm && event.key === "Enter") close(true);
    };

    if (confirm) {
      const fields = appendConfirmButtons(card, actions, close, confirmLabel, withReason);
      if (fields) ({ reasonInput, sourceSelect, sourceNoteInput } = fields);
    } else {
      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "genealogy-notice-btn danger";
      okBtn.textContent = i18n.t("relationNotice.understood");
      okBtn.onclick = () => close(true);
      actions.append(okBtn);
      setTimeout(() => okBtn.focus(), 0);
    }

    card.prepend(icon, titleEl, messageEl);
    card.append(actions);
    overlay.append(card);
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onKeyDown);
  });
};
