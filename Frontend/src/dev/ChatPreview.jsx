// Trang xem thử chat AI (K6) với dữ liệu giả, không cần backend hay đăng nhập.
// Chạy `npx vite --port 5199` rồi mở /dev/chat-preview.html
// Tham số: ?state=full|answer|clarify|empty|loading|select|error|long (long: lịch sử dài để thử cuộn), ?lang=en, ?frame=390 (vẽ trong iframe 390px để chụp màn hẹp).
// Không được import từ app chính nên không nằm trong bản build.
/* eslint-disable react-refresh/only-export-components -- trang dev là điểm vào, không export gì nên fast refresh không áp dụng */
import React, { useEffect } from "react";
import ReactDOM from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import "../styles/tokens.css";
import "../styles/ui/index.css";
import "../index.css";
import "../styles/a11y.css";
import "../app/App.css";
import { i18nReady } from "../i18n/i18n";
import { LanguageProvider } from "../i18n/LanguageContext";
import AIChatGateway from "../features/ai-chat/components/AIChatGateway";

const params = new URLSearchParams(window.location.search);
const STATES = ["full", "answer", "clarify", "empty", "loading", "select", "error", "long"];
const state = STATES.includes(params.get("state")) ? params.get("state") : "full";

localStorage.setItem("auth_user", JSON.stringify({ id: 3, role_id: 3, role_name: "member", name: "Nguyễn Minh An", person_id: 5 }));
localStorage.setItem("auth_token", "preview");

const ME = { id: 5, name: "Nguyễn Minh An" };
const RELATION_ANSWER = {
  id: 101,
  role: "assistant",
  message: "Ông Nguyễn Văn Khải là ông nội của bạn: cha của cha bạn, ông Nguyễn Văn Bình.",
  feedbackRating: 1,
  metadata: {
    messageId: 101,
    relationshipLabel: "Ông nội",
    sourcePerson: ME,
    targetPerson: { id: 12, name: "Nguyễn Văn Khải" },
    relationshipPath: ["father", "father"],
    evidence: { steps: [{ toPersonId: 8, toName: "Nguyễn Văn Bình", edgeLabel: "cha" }, { toPersonId: 12, toName: "Nguyễn Văn Khải", edgeLabel: "cha" }] },
    personIds: [12, 8, 5],
    pathNodes: [5, 8, 12],
  },
};
const CLARIFY_ANSWER = {
  id: 102,
  role: "assistant",
  message: "Trong dòng họ có hai người tên Hòa. Bạn muốn hỏi người nào?",
  metadata: {
    messageId: 102,
    clarification: {
      kind: "same_name",
      options: [
        { id: 21, label: "Nguyễn Văn Hòa", hint: "1958 · đời 4" },
        { id: 22, label: "Nguyễn Thị Hoà", hint: "1984 · đời 5" },
      ],
    },
  },
};
const EVENT_ANSWER = {
  id: 103,
  role: "assistant",
  message: "Ngày 12 tháng Chạp (âm lịch) là giỗ cụ Nguyễn Văn Khải, còn 16 ngày nữa.",
  metadata: {
    messageId: 103,
    personIds: [12],
    actions: [{ type: "create_calendar_event", label: "Thêm giỗ cụ Khải vào lịch", payload: { title: "Giỗ cụ Nguyễn Văn Khải" } }],
  },
};
const user = (id, message) => ({ id, role: "user", message });
const HISTORY = {
  full: [user(1, "Ông Nguyễn Văn Khải là gì của tôi?"), RELATION_ANSWER, user(2, "Chú Hòa sinh năm nào?"), CLARIFY_ANSWER, user(3, "Sắp tới có giỗ ai không?"), EVENT_ANSWER],
  answer: [user(1, "Ông Nguyễn Văn Khải là gì của tôi?"), RELATION_ANSWER],
  clarify: [user(2, "Chú Hòa sinh năm nào?"), CLARIFY_ANSWER],
};
HISTORY.long = [0, 1, 2].flatMap((round) => HISTORY.full.map((item) => ({ ...item, id: item.id + round * 1000 })));

const SUGGESTIONS = [
  { id: "s1", text: "Cha của ông Khải là ai?" },
  { id: "s2", text: "Ông Bình có mấy người con?", hint: "đời 3" },
  { id: "s3", text: "Nhắc tôi ngày giỗ", intent_hint: "create_event_draft" },
];

const PEOPLE = ["Nguyễn Minh An", "Nguyễn Văn Bình", "Nguyễn Văn Khải", "Nguyễn Thị Hoà", "Trần Thị Mai"]
  .map((name, index) => ({ id: index + 5, name, generation: index === 4 ? null : 5 - Math.min(index, 3) }));

function respond(url) {
  if (url.includes("/api/me/context/people")) return { people: PEOPLE };
  if (url.includes("/api/me/context")) {
    return { clanId: 1, clanName: "Họ Nguyễn", currentMemberId: state === "select" ? null : ME.id, currentMemberName: ME.name };
  }
  if (url.includes("/api/chatbot/suggestions")) return { suggestions: state === "select" ? [] : SUGGESTIONS };
  if (url.includes("/api/chatbot/history")) return { messages: HISTORY[state] || [] };
  if (url.includes("/api/chatbot/ask")) {
    if (state === "loading") return null;
    if (state === "error") return { __error: true };
    return { ...RELATION_ANSWER.metadata, answer: RELATION_ANSWER.message, messageId: Date.now() % 100000 };
  }
  return { success: true };
}

const realFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  if (!url.includes("/api/")) return realFetch(input, init);
  const body = respond(url);
  if (body === null) return new Promise(() => {});
  if (body.__error) return Promise.reject(new TypeError("Failed to fetch"));
  return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } }));
};

function OpenChatOnLoad() {
  useEffect(() => {
    const open = setTimeout(() => document.querySelector(".ai-chat-btn")?.click(), 200);
    const ask = state === "loading" || state === "error"
      ? setTimeout(() => document.querySelector(".ai-welcome-examples .ui-chip")?.click(), 1200)
      : null;
    return () => { clearTimeout(open); clearTimeout(ask); };
  }, []);
  return null;
}

function Backdrop() {
  return (
    <main style={{ minHeight: "100vh", padding: 32, background: "var(--color-parchment)", color: "var(--color-ink-brown-1)" }}>
      <h1 style={{ marginTop: 0, fontFamily: "'Noto Serif', serif" }}>Gia phả họ Nguyễn</h1>
      <p>Nền giả của trang, chỉ để xem cửa sổ trợ lý nằm trên nội dung.</p>
    </main>
  );
}

function Preview() {
  return (
    <LanguageProvider>
      <MemoryRouter initialEntries={["/user/family-tree"]}>
        <Backdrop />
        <OpenChatOnLoad />
        <AIChatGateway />
      </MemoryRouter>
    </LanguageProvider>
  );
}

// ?frame=390: vẽ trong iframe đúng 390px vì Chrome headless không cho cửa sổ hẹp hơn ~500px (như layout-preview).
function Framed({ width }) {
  const inner = new URLSearchParams(window.location.search);
  inner.delete("frame");
  return <iframe title="chat" src={`${window.location.pathname}?${inner.toString()}`} style={{ display: "block", width, height: 844, border: 0 }} />;
}

const frameWidth = Number(params.get("frame")) || 0;
const render = () => ReactDOM.createRoot(document.getElementById("root")).render(
  frameWidth ? <Framed width={frameWidth} /> : <Preview />,
);
if (frameWidth) {
  document.body.style.margin = "0";
  render();
} else {
  i18nReady.then(render, render);
}
