export function notificationLink({ link_url: link, type }, role) {
  if (role === "manager") {
    if (!link && type === "payment_report") return "/manager/fund";
    if (link === "/user/calendar") return "/manager/calendar";
    return link || "/manager/dashboard";
  }
  if (link === "/manager/fund") return "/user/fund";
  return link || "/user/dashboard";
}

// Bản ghi cũ chỉ có câu tiếng Việt. Giữ nguyên dữ liệu nếu không khớp mẫu do máy chủ tạo.
const templates = {
  new_campaign: [["campaign", "campaignMessage"]],
  payment_report: [["payment", "paymentMessage"]],
  task_assigned: [["assigned", "assignedMessage"]],
  pending_approval: [
    ["memory", "memoryMessage"], ["memory", "memoryEdited"],
    ["post", "postMessage"], ["post", "postEdited"],
  ],
};

function extractValue(text, template, field) {
  const [start, end] = template.split(field);
  if (end === undefined || !text.startsWith(start) || !text.endsWith(end)) return null;
  return text.slice(start.length, text.length - end.length) || null;
}

export function translateNotification(item, t) {
  if (!item.title || !item.message) return item;
  const original = (key) => t(`notices.${key}`, { lng: "vi", skipInterpolation: true });
  if (item.type === "manager_event_created") {
    const value = extractValue(item.title, original("event"), "{{value}}");
    if (!value) return item;
    const message = original("eventMessage").replace("{{value}}", () => value);
    const when = extractValue(item.message, message, "{{when}}");
    if (!when) return item;
    return { ...item, title: t("notices.event", { value }), message: t("notices.eventMessage", { value, when }) };
  }
  if (!Object.hasOwn(templates, item.type)) return item;
  for (const [titleKey, messageKey] of templates[item.type]) {
    if (item.title !== original(titleKey)) continue;
    const raw = extractValue(item.message, original(messageKey), "{{value}}");
    if (!raw) continue;
    const value = item.type === "pending_approval" && raw === original("member") ? t("notices.member") : raw;
    return { ...item, title: t(`notices.${titleKey}`), message: t(`notices.${messageKey}`, { value }) };
  }
  return item;
}
