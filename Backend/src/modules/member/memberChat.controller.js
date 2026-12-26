const db = require("../../config/db");
const { getRoleName } = require("../../config/roles");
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
const AI_CHAT_DISABLED_REPLY =
  "Trợ lý hỏi đáp gia phả đã được tắt. Hiện AI chỉ hỗ trợ lập kế hoạch sự kiện và sinh danh sách công việc.";

exports.getChatMessages = async (req, res) => {
  try {
    const accountId = req.user.id;
    const conversationId = await getOrCreateConversationId(accountId);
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
    return res.json({ success: true, conversation_id: conversationId, messages: rows });
  } catch (error) {
    console.error("getChatMessages error:", error);
    return res.status(500).json({ success: false, message: "Lỗi lấy lịch sử chat" });
  }
};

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

    const aiReply = ctx.clan_id ? AI_CHAT_DISABLED_REPLY : NO_CLAN_REPLY;
    const conversationId = await saveChatTurn(accountId, text, aiReply);

    return res.json({
      success: true,
      conversation_id: conversationId,
      user_message: text,
      ai_message: aiReply,
      answer: aiReply,
      intent: ctx.clan_id ? "AI_EVENT_ONLY" : "NO_CLAN",
      confidence: 1,
      user: {
        account_id: ctx.account_id,
        person_id: ctx.person_id,
        clan_id: ctx.clan_id || null,
        display_name: ctx.display_name,
        role: req.user?.role_name || getRoleName(ctx.role_id),
      },
      data: null,
    });
  } catch (error) {
    console.error("sendChatMessage error:", error);
    return res.status(500).json({ success: false, message: "Lỗi gửi tin nhắn" });
  }
};
