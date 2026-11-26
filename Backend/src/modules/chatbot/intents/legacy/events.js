// Parser ý định: ngày giỗ một người, sự kiện sắp tới, tra sự kiện, kỷ niệm. Chuyển nguyên văn từ intentParserService.js (bước L7); bản cũ, giữ tới L14.
const { normalizeText } = require('../../memberSearchService');
const { splitKinshipTerms } = require('../../kinshipTermService');
const { SELF_WORD_PATTERN, stripQuestionNoise, makeNameAlternatives } = require('../shared');

const ANNIVERSARY_TAIL = '(?:là\\s+|la\\s+|vào\\s+|vao\\s+|rơi vào\\s+|roi vao\\s+)?(?:ngày nào|ngay nao|khi nào|khi nao|bao giờ|bao gio|lúc nào|luc nao|hôm nào|hom nao|tháng nào|thang nao|ngày mấy|ngay may)';

// "Ngày giỗ của X là ngày nào?", "Giỗ cụ tổ là ngày nào?", "Giỗ ông nội tôi vào ngày nào?"
function parsePersonAnniversary(message) {
    const text = stripQuestionNoise(message);
    const normalized = normalizeText(text);
    if (!/\b(gio|ky nhat)\b/.test(normalized)) return null;
    let match = text.match(new RegExp('(?:ngày\\s+giỗ|ngay\\s+gio|giỗ|gio|kỵ\\s+nhật|ky\\s+nhat)\\s+(?:của\\s+|cua\\s+)?(.+?)\\s+' + ANNIVERSARY_TAIL, 'i'));
    // Nói đảo: "bác Bình giỗ ngày nào", "ông nội tôi giỗ khi nào".
    if (!match) match = text.match(new RegExp('^(.+?)\\s+(?:giỗ|gio|kỵ\\s+nhật|ky\\s+nhat)\\s+' + ANNIVERSARY_TAIL + '$', 'i'));
    if (!match) return null;
    const subject = match[1].replace(/\s+(năm nay|nam nay|năm tới|nam toi|năm sau|nam sau)$/i, '').trim();
    const plain = normalizeText(subject);
    // "Ngày giỗ sắp tới là khi nào" hỏi danh sách sự kiện, không hỏi một người.
    if (!subject || /^(sap toi|tiep theo|ke tiep|gan nhat|nay|tiep)$/.test(plain)) return null;
    if (/^(cu to|ong to|thuy to|cu thuy to|ong ba to)$/.test(plain)) {
        return { intent: 'person_anniversary', confidence: 0.88, entities: { source: 'clan' } };
    }
    // "Giỗ tổ" thường là ngày lễ chung của họ: tìm sự kiện trước, không có mới lấy ngày giỗ thủy tổ.
    if (/^(to|ho|dong ho|to ho)$/.test(plain)) {
        return { intent: 'person_anniversary', confidence: 0.8, entities: { source: 'clan', preferEvent: 'giỗ tổ' } };
    }
    const withoutSelf = subject.replace(new RegExp('\\s+(?:của\\s+|cua\\s+)?' + SELF_WORD_PATTERN + '$', 'i'), '').trim();
    const { terms, rest } = splitKinshipTerms(withoutSelf);
    if (terms.length === 1 && !rest.length) {
        return { intent: 'person_anniversary', confidence: 0.86, entities: { source: 'kinship', kinshipTerm: terms[0].keys[0] } };
    }
    return { intent: 'person_anniversary', confidence: 0.84, entities: { source: 'named_person', targetName: makeNameAlternatives(subject) } };
}

function detectEventWindow(normalized) {
    if (/\bhom nay\b/.test(normalized)) return 'today';
    if (/\bngay mai\b/.test(normalized)) return 'tomorrow';
    if (/\b(tuan sau|tuan toi)\b/.test(normalized)) return 'next_week';
    if (/\btuan nay\b/.test(normalized)) return 'week';
    if (/\b(thang sau|thang toi)\b/.test(normalized)) return 'next_month';
    if (/\bthang nay\b/.test(normalized)) return 'month';
    return null;
}

function parseEventsUpcoming(message) {
    // "lịch sử" là câu hỏi về dòng họ, không phải lịch sự kiện.
    const normalized = normalizeText(stripQuestionNoise(message)).replace(/\blich su\b/g, ' ');
    const asksEvent = /\b(su kien|ngay gio|lich|sap toi|sap co|sap dien ra|to chuc)\b/.test(normalized);
    const inClanScope = /\b(dong ho|ho toc|gia pha|nha tho|tu duong|le|gio)\b/.test(normalized);
    const eventNoun = /\b(su kien|lich|gio|ngay gio|ky nhat|sinh nhat|le hoi|le)\b/.test(normalized);
    const hasWhen = /\b(sap toi|sap co|sap dien ra|sap den|hom nay|ngay mai|tuan nay|tuan sau|tuan toi|thang nay|thang sau|thang toi|gan day|ke tiep|tiep theo)\b/.test(normalized);
    if (!(asksEvent && inClanScope) && !(eventNoun && hasWhen)) return null;

    const kind = /\b(gio|ky nhat)\b/.test(normalized)
        ? 'death_anniversary'
        : /\bsinh nhat\b/.test(normalized)
            ? 'birthday'
            : null;
    return {
        intent: 'events_upcoming',
        confidence: 0.84,
        entities: { window: detectEventWindow(normalized), kind },
    };
}

// Từ chỉ sự kiện của họ (nhiều chữ để không nhầm họ "Lê" với "lễ").
const EVENT_LOOKUP_WORDS = /\b(hop ho|hop chi|hop mat|hop toc|gio to|le hoi|le gio|le mung tho|mung tho|tao mo|dai hoi|khanh thanh|trung tu|sinh hoat ho|tet ho|le tet|le cung)\b/;

// "Họp họ năm nay tổ chức khi nào?", "Lễ mừng thọ ông Bình vào ngày nào?"
function parseEventLookup(message) {
    const text = stripQuestionNoise(message);
    const normalized = normalizeText(text);
    if (!/\b(khi nao|bao gio|ngay nao|luc nao|vao ngay|dien ra|o dau)\b/.test(normalized)) return null;
    if (!EVENT_LOOKUP_WORDS.test(normalized)) return null;
    const keyword = text
        .replace(/\s+(năm nay|nam nay|năm sau|nam sau|tháng này|thang nay|sắp tới|sap toi|lần tới|lan toi)(?=\s|$)/gi, ' ')
        .replace(/\s+(sẽ\s+|se\s+|được\s+|duoc\s+)?(tổ chức|to chuc|diễn ra|dien ra)(\s.*)?$/i, '')
        .replace(/\s+(là\s+|la\s+|vào\s+|vao\s+)?(khi nào|khi nao|bao giờ|bao gio|ngày nào|ngay nao|lúc nào|luc nao|ở đâu|o dau)(\s.*)?$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (!keyword) return null;
    return { intent: 'event_lookup', confidence: 0.82, entities: { keyword } };
}

function parseMemoriesStories(message) {
    const normalized = normalizeText(stripQuestionNoise(message));
    if (!/\b(ky niem|ki niem|cau chuyen|chuyen xua|hoi uc|gia truyen|ke chuyen)\b/.test(normalized)) return null;
    return {
        intent: 'memories_stories',
        confidence: 0.82,
        entities: {},
    };
}

module.exports = {
    parsePersonAnniversary,
    parseEventsUpcoming,
    parseEventLookup,
    parseMemoriesStories,
};
