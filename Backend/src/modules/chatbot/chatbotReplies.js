const relationshipEngine = require('./relationshipEngine');
const explanationService = require('./relationshipExplanationService');
const { plainLower } = require('./text/vietnameseText');

const normalizeName = (value) => plainLower(value).trim();

// Gợi ý câu hỏi tiếp theo về người vừa được hỏi tới.
function followUpSuggestions(subject, graph, askedMessage) {
    const person = graph?.people.get(Number(subject?.id)) || subject;
    const name = relationshipEngine.personName(person) || subject?.name;
    if (!name) return [];
    const spouseWord = Number(person?.gender) === 2 ? 'Chồng' : 'Vợ';
    const items = [
        `${spouseWord} của ${name} là ai?`,
        `Con của ${name} là ai?`,
        Number(person?.is_living) === 0 ? `Ngày giỗ của ${name} là ngày nào?` : `${name} sinh năm nào?`,
        `${name} là gì của tôi?`,
    ];
    const asked = normalizeName(askedMessage).replace(/[?.!]/g, '');
    return items
        .filter((text) => normalizeName(text).replace(/[?.!]/g, '') !== asked)
        .map((text) => ({ type: 'quick_question', text }));
}

function formatPeopleList(people) {
    return people.map((person) => relationshipEngine.personName(person)).filter(Boolean).join(', ');
}

function normalizeShortcutMessage(message) {
    return plainLower(String(message || '').trim())
        .replace(/[!?.~,;:]+/g, '')
        .replace(/\s+/g, ' ');
}

function isCommonChatShortcut(message) {
    const text = normalizeShortcutMessage(message);
    if (!text) return false;
    return /^(hi|hello|hey|alo|ok|okay|thanks|thank you|cam on|chao|xin chao|u|uh|um|vang|da|duoc|roi)(\s+(ban|anh|chi|em|toi|nhe|nha|a))?$/.test(text);
}

function buildSuggestedQuestions(userProfile = {}, clanInfo = {}) {
    const displayName = String(userProfile.display_name || '').trim();
    return [
        'Gia phả có bao nhiêu người?',
        'Dòng họ này có mấy đời?',
        'Giới thiệu về dòng họ',
        displayName ? `Trong gia phả có ${displayName} không?` : 'Sắp tới có sự kiện hoặc ngày giỗ nào?',
    ];
}

// Câu không nhận ra: nếu không dính gì tới gia phả thì nói rõ ngoài phạm vi, kèm ví dụ hỏi được.
function buildUnknownAnswer(message) {
    const text = normalizeShortcutMessage(message);
    const inScope = /\b(gia pha|dong ho|ho toc|doi|gio|to tien|thuy to|con|chau|ong|ba|cha|bo|me|vo|chong|anh|chi|em|chu|bac|co|di|cau|cu|nha tho|su kien|lich|ky niem|sinh|mat)\b/.test(text);
    return inScope
        ? 'Tôi chưa nắm được ý câu hỏi. Bạn thử hỏi theo dạng: "Ông nội tôi là ai?", "Con của Nguyễn Văn A là ai?", "Ngày giỗ của Nguyễn Văn A là ngày nào?".'
        : 'Câu này nằm ngoài phạm vi gia phả nên tôi chưa trả lời được. Tôi có thể giúp tra quan hệ họ hàng, thông tin thành viên, ngày giỗ, sự kiện và lịch sử dòng họ — ví dụ: "Gia phả có bao nhiêu người?", "Sắp tới có giỗ ai không?".';
}

// "Cảm ơn" -> không có gì; "ok/vâng" -> mời hỏi tiếp; còn lại là lời chào.
function buildShortcutReply(message, userProfile = {}, clanInfo = {}) {
    const text = normalizeShortcutMessage(message);
    if (/^(cam on|thanks|thank you|thank)/.test(text)) return 'Không có gì ạ! Bạn cần tra thêm gì về gia phả cứ hỏi tôi nhé.';
    if (/^(ok|okay|vang|da|duoc|roi|u|uh|um)\b/.test(text)) return 'Vâng. Bạn muốn hỏi gì tiếp về gia phả?';
    return buildGreetingReply(userProfile, clanInfo);
}

function buildGreetingReply(userProfile = {}, clanInfo = {}) {
    const displayName = String(userProfile.display_name || '').trim();
    const clanName = String(clanInfo.clan_name || '').trim();
    const hello = displayName ? `Chào ${displayName}.` : 'Chào bạn.';
    const scope = clanName ? ` trong dòng họ ${clanName}` : '';
    return `${hello} Tôi có thể giúp bạn tra quan hệ, tìm thông tin thành viên, xem lịch sử, kỷ niệm và thống kê gia phả${scope}.`;
}

function publicRelationPayload(payload) {
    if (!payload) return payload;
    const visualizer = payload.relationshipPath
        ? explanationService.buildPathVisualizer({
            relationshipPath: payload.relationshipPath,
            relationshipLabel: payload.relationshipLabel || payload.relationshipKey || null,
        })
        : null;
    return visualizer ? { ...payload, pathVisualizer: visualizer } : payload;
}

module.exports = {
    normalizeName,
    formatPeopleList,
    isCommonChatShortcut,
    buildSuggestedQuestions,
    buildShortcutReply,
    buildUnknownAnswer,
    publicRelationPayload,
    followUpSuggestions,
};
