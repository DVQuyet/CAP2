// Lịch sử, nhà thờ, trưởng họ, kỷ niệm của dòng họ và lời chào, lời giới thiệu khả năng của trợ lý.
const { explainResolvedIntent } = require('./explain');

async function handleClanHistoryIntent({ message, parsed, context, planner }) {
    const clanName = context.clanInfo?.clan_name || 'dòng họ';
    const history = String(context.clanInfo?.history || '').trim();
    return {
        success: true,
        intent: parsed.intent,
        answer: history ? `${clanName}: ${history}` : 'Hiện chưa có thông tin lịch sử dòng họ trong gia phả này.',
        confidence: history ? (parsed.confidence || 0.8) : 0.45,
        source: 'database',
        planner,
        resolvedData: { type: 'clan_info', data: context.clanInfo || {} },
        ai: { plannerUsed: planner?.source === 'llm_planner' && planner.accepted, explanationUsed: false },
    };
}

// Nhà thờ họ, trưởng họ.
async function handleClanInfoIntent({ parsed, context, planner }) {
    const clan = context.clanInfo || {};
    const field = parsed.entities?.field;
    let answer;
    if (field === 'hall') {
        answer = clan.hall_address
            ? `Theo thông tin dòng họ ${clan.clan_name || ''}: ${String(clan.hall_address).trim()}.`.replace(/\s+:/, ':')
            : 'Gia phả hiện chưa ghi địa chỉ nhà thờ họ.';
    } else if (field === 'notable') {
        answer = 'Gia phả hiện chưa có dữ liệu về chức vụ, nghề nghiệp hay thành tích của thành viên nên tôi chưa trả lời được. Bạn có thể xem phần tiểu sử trong hồ sơ từng thành viên (nếu có), hoặc hỏi "Đinh Văn A là ai?".';
    } else if (field === 'eldest_daughter_in_law') {
        answer = 'Gia phả hiện chưa ghi nhận dâu trưởng của dòng họ (chưa có dữ liệu chi trưởng/trưởng họ). Bạn có thể hỏi "Vợ của X là ai?" nếu biết người con trai trưởng.';
    } else {
        answer = 'Gia phả hiện chưa ghi nhận trưởng họ. Quản lý dòng họ có thể bổ sung khi hệ thống có thông tin này.';
    }
    return {
        success: true,
        intent: parsed.intent,
        answer,
        confidence: field === 'hall' && clan.hall_address ? (parsed.confidence || 0.85) : 0.5,
        source: 'database',
        planner,
        ai: { plannerUsed: planner?.source === 'llm_planner' && planner.accepted, explanationUsed: false },
    };
}

async function handleMemoriesIntent({ message, parsed, context, planner }) {
    const resolvedData = { type: 'memories', data: context.recentMemories || [] };
    const ai = await explainResolvedIntent({ intent: parsed.intent, message, resolvedData, context });
    const fallback = context.recentMemories?.length
        ? context.recentMemories.map((item) => `${item.title}: ${String(item.content || '').slice(0, 180)}`).join('\n')
        : 'Hiện chưa có kỷ niệm gia đình phù hợp được ghi nhận.';
    return {
        success: true,
        intent: parsed.intent,
        answer: ai.explanation || fallback,
        confidence: context.recentMemories?.length ? (parsed.confidence || 0.78) : 0.42,
        source: 'database',
        planner,
        resolvedData,
        ai: { plannerUsed: planner?.source === 'llm_planner' && planner.accepted, explanationUsed: ai.aiUsed, llmRejected: ai.llmRejected || null },
    };
}

const CAPABILITIES_REPLY = [
    'Tôi có thể giúp bạn:',
    '• Tra quan hệ: "Cha của [tên] là ai?", "Ông nội tôi là ai?", "[tên] là gì của tôi?"',
    '• Tra thông tin: "[tên] sinh năm nào?", "[tên] thuộc đời thứ mấy?", "Những người cùng đời với tôi"',
    '• Thống kê: "Gia phả có bao nhiêu người?", "Dòng họ có mấy đời?"',
    '• Lịch: "Sắp tới có giỗ ai không?", "Tháng này có sinh nhật ai?"',
    '• Tạo lịch: "Nhắc tôi giỗ ông nội ngày 15/3 âm lịch" rồi bấm "Thêm vào lịch".',
].join('\n');

async function handleGeneralChatIntent({ message, parsed, context, planner }) {
    const resolvedData = { type: 'general', data: null };
    if (parsed?.entities?.topic === 'capabilities') {
        return {
            success: true,
            intent: parsed.intent,
            answer: CAPABILITIES_REPLY,
            confidence: parsed.confidence || 0.8,
            source: 'assistant',
            planner,
            resolvedData,
            ai: { plannerUsed: false, explanationUsed: false },
        };
    }
    const ai = await explainResolvedIntent({ intent: parsed.intent, message, resolvedData, context });
    return {
        success: true,
        intent: parsed.intent,
        answer: ai.explanation || 'Chào bạn, tôi có thể giúp tra quan hệ, thông tin thành viên, kỷ niệm và lịch sử dòng họ.',
        confidence: parsed.confidence || 0.6,
        source: 'assistant',
        planner,
        resolvedData,
        ai: { plannerUsed: planner?.source === 'llm_planner' && planner.accepted, explanationUsed: ai.aiUsed, llmRejected: ai.llmRejected || null },
    };
}

module.exports = { handleClanHistoryIntent, handleClanInfoIntent, handleMemoriesIntent, handleGeneralChatIntent };
