// Ý định mới (mục C, L15 của kế hoạch) đăng ký ở đây thay vì thêm nhánh vào chatbotController.js (file đã quá dài,
// không được dài thêm). Mỗi dòng: tên intent -> hàm handle(ctx) trả payload như các handler cũ (answer, intent, people...).
// ctx: { res, clanId, currentMemberId, accountId, message, parsed, context, planner, turn, memory }.
// Handler chỉ trả lời bằng dữ liệu đọc từ DB của đúng dòng họ và không vượt quyền người hỏi (CLAUDE.md).
const { handleCustomsKnowledge } = require('./customs/customsHandler');

const HANDLERS = {
    customs_knowledge: handleCustomsKnowledge, // kiến thức lễ, giỗ, cách gọi họ hàng: kho soạn sẵn, ngoài kho nhờ LLM phong tục
};

const hasExtraIntent = (intent) => Object.prototype.hasOwnProperty.call(HANDLERS, intent);

async function handleExtraIntent(intent, ctx) {
    return HANDLERS[intent](ctx);
}

module.exports = { hasExtraIntent, handleExtraIntent };
