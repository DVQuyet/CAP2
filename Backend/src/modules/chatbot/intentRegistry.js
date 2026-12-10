// Ý định mới (mục C, L15 của kế hoạch) đăng ký ở đây thay vì thêm nhánh vào chatbotController.js (file đã quá dài,
// không được dài thêm). Mỗi dòng: tên intent -> hàm handle(ctx) trả payload như các handler cũ (answer, intent, people...).
// ctx: { res, clanId, currentMemberId, accountId, message, parsed, context, planner, turn, memory }.
// Handler chỉ trả lời bằng dữ liệu đọc từ DB của đúng dòng họ và không vượt quyền người hỏi (CLAUDE.md).
const { handleNamedDescendants } = require('./namedDescendantsHandler');

const HANDLERS = {
    named_descendants: handleNamedDescendants, // "Chắt của cụ Thành gồm những ai?" (L15)
};

const hasExtraIntent = (intent) => Object.prototype.hasOwnProperty.call(HANDLERS, intent);

async function handleExtraIntent(intent, ctx) {
    return HANDLERS[intent](ctx);
}

module.exports = { hasExtraIntent, handleExtraIntent };
