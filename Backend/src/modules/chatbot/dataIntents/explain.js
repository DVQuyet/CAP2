// Nhờ LLM diễn đạt lại dữ kiện đã tra (chỉ câu kể chuyện), dùng chung cho các intent dữ liệu.
const chatbotAI = require('../chatbotAI');

// Câu trả lời dữ kiện (người, ngày, số, danh sách) đã đầy đủ và chính xác: không gửi LLM diễn đạt lại để khỏi chậm
// và khỏi sai số. Chỉ câu kể chuyện (kỷ niệm) mới nhờ LLM. CHATBOT_LLM_REWRITE=all để bật lại cho mọi câu.
const LLM_REWRITE_INTENTS = new Set(['memories_stories']);

async function explainResolvedIntent({ intent, message, resolvedData, context }) {
    if (process.env.CHATBOT_LLM_REWRITE !== 'all' && !LLM_REWRITE_INTENTS.has(intent)) {
        return { explanation: null, aiUsed: false };
    }
    const result = await chatbotAI.explainRelationship({
        intent,
        userMessage: message,
        resolvedData,
        clanContext: {
            clan_name: context.clanInfo?.clan_name,
            history: context.clanInfo?.history,
            hall_address: context.clanInfo?.hall_address,
        },
        userProfile: context.userProfile || {},
        recentMemories: context.recentMemories || [],
        history: context.history || [],
    });
    const explanation = String(result?.data?.explanation || '').trim();
    const llmRejected = result?.data?.rejected || null;
    if (result.success && result.data?.success && explanation && !llmRejected) return { explanation, aiUsed: true };
    // Câu LLM bị bác (bịa tên/năm): dùng câu trả lời theo luật của nơi gọi, không dùng bản dựng sẵn của fallbackExplain.
    return { explanation: null, aiUsed: false, llmRejected };
}

module.exports = { explainResolvedIntent };
