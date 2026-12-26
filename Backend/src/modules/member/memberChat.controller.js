const db = require("../../config/db");
const { getRoleName } = require("../../config/roles");
const assistant = require("../chatbot/chatbotController");
const { withRelationTransaction } = require("../genealogy/relationCommand.service");
const { getAccountContext } = require("./memberAccount.helpers");

const getOrCreateConversationId = async (accountId, connection = db) => {
  const [existing] = await connection.query(
    "SELECT id FROM conversations WHERE account_id = ? ORDER BY id ASC LIMIT 1",
    [accountId]
  );
  if (existing.length > 0) return existing[0].id;

  const [created] = await connection.query(
    "INSERT INTO conversations (account_id, title) VALUES (?, ?)",
    [accountId, "Hội thoại gia phả"]
  );
  return created.insertId;
};

// Câu hỏi và câu trả lời lưu trong một transaction; lỗi ghi được ném ra để API không báo thành công khi chưa lưu.
const saveChatTurn = (accountId, question, answer) => withRelationTransaction(null, async (connection) => {
  const conversationId = await getOrCreateConversationId(accountId, connection);
  for (const [senderType, content] of [["user", question], ["ai", answer]]) {
    await connection.query(
      "INSERT INTO messages (conversation_id, sender_type, content) VALUES (?, ?, ?)",
      [conversationId, senderType, content]
    );
  }
  return conversationId;
});

const NO_CLAN_REPLY =
  "Tài khoản của bạn chưa được gắn vào dòng họ (clan). Vui lòng liên hệ quản lý để được cấp quyền truy cập cây gia phả.";

// Khung hỏi nhanh ở trang chính dùng chung trợ lý, bộ lọc quyền và lịch sử với /api/chatbot:
// gọi thẳng handler ở đó và giữ lại câu trả lời thay vì gửi đi.
const callAssistant = async (handler, req, { body = {}, query = {} }) => {
  const result = {
    statusCode: 200,
    body: null,
    headersSent: false,
    locals: {},
    set() { return this; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; this.headersSent = true; return this; },
  };
  const request = Object.create(req, { body: { value: body, writable: true }, query: { value: query } });
  await handler(request, result);
  return result;
};

const replyError = (res, result, fallback) =>
  res.status(result.statusCode).json({ success: false, code: result.body?.code, message: result.body?.message || fallback });

const oldMessages = async (conversationId) => {
  const [rows] = await db.query(
    `
    SELECT id, sender_type, content, created_at
    FROM (
      SELECT id, sender_type, content, created_at
      FROM messages
      WHERE conversation_id = ?
      ORDER BY id DESC
      LIMIT 200
    ) recent
    ORDER BY id ASC
    `,
    [conversationId]
  );
  return rows;
};

exports.getChatMessages = async (req, res) => {
  try {
    const accountId = req.user.id;
    const ctx = await getAccountContext(accountId);
    const conversationId = await getOrCreateConversationId(accountId);
    if (!ctx?.clan_id) {
      return res.json({ success: true, conversation_id: conversationId, messages: await oldMessages(conversationId) });
    }

    const result = await callAssistant(assistant.history, req, { query: { clanId: ctx.clan_id, limit: 100 } });
    if (result.statusCode !== 200) return replyError(res, result, "Lỗi lấy lịch sử chat");
    const messages = (result.body.messages || []).map((row) => ({
      id: row.id,
      sender_type: row.role === "user" ? "user" : "ai",
      content: row.message,
      created_at: row.created_at,
    }));
    return res.json({ success: true, conversation_id: conversationId, messages });
  } catch (error) {
    console.error("getChatMessages error:", error);
    return res.status(500).json({ success: false, message: "Lỗi lấy lịch sử chat" });
  }
};

const sendReply = (req, res, { ctx, text, conversationId, answer, intent, confidence, data }) => res.json({
  success: true,
  conversation_id: conversationId,
  user_message: text,
  ai_message: answer,
  answer,
  intent,
  confidence,
  user: {
    account_id: ctx.account_id,
    person_id: ctx.person_id,
    clan_id: ctx.clan_id || null,
    display_name: ctx.display_name,
    role: req.user?.role_name || getRoleName(ctx.role_id),
  },
  data,
});

exports.sendChatMessage = async (req, res) => {
  try {
    const accountId = req.user.id;
    const { message } = req.body;
    const text = String(message || "").trim();
    if (!text) {
      return res.status(400).json({ success: false, message: "Tin nhắn không được để trống" });
    }

    const ctx = await getAccountContext(accountId);
    if (!ctx) {
      return res.status(401).json({ success: false, message: "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại." });
    }
    if (!ctx.clan_id) {
      const conversationId = await saveChatTurn(accountId, text, NO_CLAN_REPLY);
      return sendReply(req, res, { ctx, text, conversationId, answer: NO_CLAN_REPLY, intent: "NO_CLAN", confidence: 1, data: null });
    }

    const conversationId = await getOrCreateConversationId(accountId);
    const result = await callAssistant(assistant.ask, req, { body: { message: text, clanId: ctx.clan_id, conversationId } });
    const reply = result.body;
    if (result.statusCode !== 200 || !reply?.answer) return replyError(res, result, "Lỗi gửi tin nhắn");
    // Khung chat tải lại lịch sử sau mỗi câu: chưa lưu được thì báo lỗi, đừng để câu trả lời biến mất.
    if (!reply.messageId) throw new Error("Chưa lưu được câu trả lời của trợ lý");
    return sendReply(req, res, {
      ctx, text, conversationId, answer: reply.answer, intent: reply.intent || null, confidence: reply.confidence ?? null, data: reply,
    });
  } catch (error) {
    console.error("sendChatMessage error:", error);
    return res.status(500).json({ success: false, message: "Lỗi gửi tin nhắn" });
  }
};
