import test from "node:test";
import assert from "node:assert/strict";
import { createInstance } from "i18next";
import vi from "../src/i18n/locales/notifications/vi.json" with { type: "json" };
import en from "../src/i18n/locales/notifications/en.json" with { type: "json" };
import { notificationLink, translateNotification } from "../src/features/notifications/model/notificationView.js";

const i18n = createInstance();
await i18n.init({
  lng: "en", fallbackLng: "vi", interpolation: { escapeValue: false },
  resources: { vi: { translation: { notices: vi } }, en: { translation: { notices: en } } },
});

test("chuông mở đúng cổng cho quỹ, lịch và báo cáo nộp quỹ thiếu link", () => {
  const campaign = { type: "new_campaign", link_url: "/manager/fund" };
  const event = { type: "manager_event_created", link_url: "/user/calendar" };
  assert.equal(notificationLink(campaign, "member"), "/user/fund");
  assert.equal(notificationLink(campaign, "manager"), "/manager/fund");
  assert.equal(notificationLink(event, "manager"), "/manager/calendar");
  assert.equal(notificationLink(event, "member"), "/user/calendar");
  assert.equal(notificationLink({ type: "payment_report", link_url: null }, "manager"), "/manager/fund");
  assert.equal(notificationLink({}, "manager"), "/manager/dashboard");
  assert.equal(notificationLink({ link_url: "/user/tasks?taskId=30008" }, "member"), "/user/tasks?taskId=30008");
});

test("mẫu thông báo hai ngôn ngữ có cùng khóa và biến", () => {
  assert.deepEqual(Object.keys(vi).sort(), Object.keys(en).sort());
  const variables = (text) => (text.match(/{{\w+}}/g) || []).sort();
  for (const key of Object.keys(vi)) assert.deepEqual(variables(vi[key]), variables(en[key]), key);
});

test("dịch mẫu có sẵn, giữ tên người, tên việc và ngày của sự kiện", () => {
  const samples = [
    ["task_assigned", "assigned", "assignedMessage", "Kê bàn"],
    ["new_campaign", "campaign", "campaignMessage", "Giỗ tổ"],
    ["payment_report", "payment", "paymentMessage", "An"],
    ["manager_event_created", "event", "eventMessage", "Giỗ tổ"],
    ["pending_approval", "memory", "memoryMessage", "An"],
    ["pending_approval", "post", "postEdited", "An"],
  ];
  for (const [type, title, message, value] of samples) {
    const params = { value, when: "03/01/2026" };
    const render = (lng, key) => i18n.t(`notices.${key}`, { lng, ...params });
    const item = { type, title: render("vi", title), message: render("vi", message) };
    const translated = translateNotification(item, i18n.getFixedT("en"));
    assert.equal(translated.title, render("en", title));
    assert.equal(translated.message, render("en", message));
    assert.deepEqual(translateNotification(item, i18n.getFixedT("vi")), item);
  }
});

test("không thay nội dung khác mẫu dù cùng loại thông báo", () => {
  const item = { type: "task_assigned", title: vi.assigned, message: "Kê bàn" };
  assert.equal(translateNotification(item, i18n.getFixedT("en")), item);
});
