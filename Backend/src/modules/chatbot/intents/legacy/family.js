// Parser ý định: con ruột/nuôi, con, vợ chồng, cha mẹ của một người. Chuyển nguyên văn từ intentParserService.js (bước L7); bản cũ, giữ tới L14.
const { normalizeText } = require('../../memberSearchService');
const { SELF_WORD_PATTERN, stripQuestionNoise, makeNameAlternatives } = require('../shared');

// "Đinh Văn Phúc là con ruột hay con nuôi?", "X có phải con nuôi không?"
function parseChildStatus(message) {
    const text = stripQuestionNoise(message);
    const normalized = normalizeText(text);
    let nameText = null;
    if (/^.+? (la )?con (ruot|nuoi|rieng)( hay| hoac)( la)? con (ruot|nuoi|rieng)$/.test(normalized)) {
        nameText = text.split(/\s+(?:là\s+|la\s+)?con\s+/i)[0];
    } else if (/^.+? co phai (la )?con (ruot|nuoi|rieng)( cua .+?)?( khong)?$/.test(normalized)) {
        nameText = text.split(/\s+(?:có phải|co phai)\s+/i)[0];
    }
    if (!nameText || new RegExp('^' + SELF_WORD_PATTERN + '$', 'i').test(nameText.trim())) return null;
    return { intent: 'child_status', confidence: 0.86, entities: { targetName: makeNameAlternatives(nameText.trim()) } };
}

function parseChildren(message) {
    const text = stripQuestionNoise(message);
    const normalized = normalizeText(text);

    if (!normalized.includes('con')) return null;

    const ORDER_WORDS = { hai: 2, ba: 3, tu: 4, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10 };
    const filterOf = (word) => {
        const value = normalizeText(word);
        if (/^(nuoi)$/.test(value)) return { childFilter: 'adopted' };
        if (/^(rieng)$/.test(value)) return { childFilter: 'step' };
        if (/^(ruot)$/.test(value)) return { childFilter: 'biological' };
        if (/^(trai)$/.test(value)) return { childFilter: 'son' };
        if (/^(gai)$/.test(value)) return { childFilter: 'daughter' };
        if (/^(truong|ca|dau long|dau)$/.test(value)) return { order: 'first' };
        if (/^(ut)$/.test(value)) return { order: 'last' };
        const nth = value.match(/^thu (\d+|\S+)$/);
        if (nth) return { order: Number(nth[1]) || ORDER_WORDS[nth[1]] || null };
        return null;
    };
    // "Con nuôi/con trưởng/con thứ hai của X là ai"
    const typed = text.match(/^(?:ai\s+là\s+|ai\s+la\s+)?con\s+(nuôi|nuoi|riêng|rieng|ruột|ruot|trưởng|truong|cả|ca|út|ut|đầu lòng|dau long|thứ\s+\S+|thu\s+\S+)\s+(?:của|cua)\s+(.+?)(?:\s+(?:là ai|la ai|tên gì|ten gi|là những ai|la nhung ai|gồm những ai|gom nhung ai|gồm ai|gom ai))?$/i);
    if (typed && filterOf(typed[1]) && !new RegExp('^' + SELF_WORD_PATTERN + '$', 'i').test(typed[2].trim())) {
        return { intent: 'list_children', confidence: 0.88, entities: { targetName: makeNameAlternatives(typed[2]), ...filterOf(typed[1]) } };
    }
    // "X có mấy con nuôi/con trai"
    const countTyped = text.match(/^(.+?)\s+(?:có|co)\s+(?:mấy|may|bao nhiêu|bao nhieu)\s+(?:người\s+|nguoi\s+)?con(?:\s+(nuôi|nuoi|riêng|rieng|ruột|ruot|trai|gái|gai))?(?:\s+(?:không|khong))?$/i);
    if (countTyped && !new RegExp('^' + SELF_WORD_PATTERN + '$', 'i').test(countTyped[1].trim())) {
        return { intent: 'list_children', confidence: 0.88, entities: { targetName: makeNameAlternatives(countTyped[1]), count: true, ...(countTyped[2] ? filterOf(countTyped[2]) : {}) } };
    }

    let target = '';
    let normalizedMatch = normalized.match(/^con cua (.+?) (la ai|gom ai|la nhung ai)$/i);
    if (normalizedMatch) target = normalizedMatch[1];
    if (!target) {
        normalizedMatch = normalized.match(/^ai la con cua (.+)$/i);
        if (normalizedMatch) target = normalizedMatch[1];
    }
    let match = text.match(/^con\s+của\s+(.+?)\s+(là\s+ai|gồm\s+ai|là\s+những\s+ai)$/i);
    if (!target && match) target = match[1];

    if (!target) {
        match = text.match(/^(.+?)\s+có\s+(mấy\s+)?(người\s+)?con/i);
        if (match) target = match[1];
    }

    if (!target) {
        normalizedMatch = normalized.match(/^(.+?) co (may )?(nguoi )?con/i);
        if (normalizedMatch) target = normalizedMatch[1];
    }

    if (!target) return null;
    // "Con của tôi", "Tôi có mấy người con": người hỏi là gốc, để tra xưng hô xử lý.
    if (new RegExp(`^${SELF_WORD_PATTERN}$`, 'i').test(String(target).trim())) return null;
    return {
        intent: 'list_children',
        confidence: 0.88,
        entities: {
            targetName: makeNameAlternatives(target),
        },
    };
}

function parseSpouse(message) {
    const text = stripQuestionNoise(message);
    const normalized = normalizeText(text);
    const isSelf = (value) => new RegExp('^' + SELF_WORD_PATTERN + '$', 'i').test(String(value || '').trim());
    // "X có mấy vợ/chồng"
    const count = text.match(/^(.+?)\s+(?:có|co)\s+(?:mấy|may|bao nhiêu|bao nhieu)\s+(?:người\s+|nguoi\s+)?(vợ|chồng|vo|chong)(?:\s+(?:không|khong))?$/i);
    if (count && !isSelf(count[1])) {
        return {
            intent: 'find_spouse',
            confidence: 0.86,
            entities: { spouseType: normalizeText(count[2]) === 'chong' ? 'husband' : 'wife', targetName: makeNameAlternatives(count[1]), count: true },
        };
    }
    // "Đinh Thị Mai lấy ai", "ông Hòa cưới ai": hỏi vợ/chồng của X (giới tính tự suy ra từ dữ liệu).
    const marry = text.match(/^(.+?)\s+(?:lấy|lay|cưới|cuoi|kết hôn với|ket hon voi)\s+(?:ai|người nào|nguoi nao)$/i);
    if (marry && !isSelf(marry[1])) {
        return { intent: 'find_spouse', confidence: 0.84, entities: { spouseType: 'wife', targetName: makeNameAlternatives(marry[1]) } };
    }
    // "Vợ lẽ/vợ cả/vợ hai của X là ai"
    const ranked = text.match(/^(?:ai\s+là\s+|ai\s+la\s+)?((?:vợ|vo)\s+(?:lẽ|le|bé|be|hai|ba|thứ\s+\S+|thu\s+\S+|sau|cả|ca|đầu|dau|trước|truoc))\s+(?:của|cua)\s+(.+?)(?:\s+(?:là ai|la ai|tên gì|ten gi|là những ai|la nhung ai|gồm những ai|gom nhung ai))?$/i);
    if (ranked && !isSelf(ranked[2])) {
        const rank = /\b(ca|dau|truoc)$/.test(normalizeText(ranked[1])) ? 'first' : 'secondary';
        return { intent: 'find_spouse', confidence: 0.86, entities: { spouseType: 'wife', rank, targetName: makeNameAlternatives(ranked[2]) } };
    }
    const normalizedMatch = normalized.match(/^(vo|chong) cua (.+?)( la ai| ten gi)?$/i);
    if (normalizedMatch) {
        return {
            intent: 'find_spouse',
            confidence: 0.88,
            entities: {
                spouseType: normalizedMatch[1] === 'chong' ? 'husband' : 'wife',
                targetName: makeNameAlternatives(normalizedMatch[2]),
            },
        };
    }
    const match = text.match(/^(vợ|chồng|vo|chong)\s+của\s+(.+?)\s+(là\s+ai|tên\s+gì)?$/i);
    if (!match) return null;

    return {
        intent: 'find_spouse',
        confidence: 0.88,
        entities: {
            spouseType: normalizeText(match[1]).includes('chong') ? 'husband' : 'wife',
            targetName: makeNameAlternatives(match[2]),
        },
    };
}

function parseParents(message) {
    const text = stripQuestionNoise(message);
    const normalized = normalizeText(text);
    const normalizedMatch = normalized.match(/^ai la (cha|bo|ba|me|cha me|bo me) cua (.+)$/i);
    if (normalizedMatch) {
        const parentWord = normalizedMatch[1];
        const parentType = parentWord.includes('me')
            ? (parentWord.includes('cha') || parentWord.includes('bo') ? 'both' : 'mother')
            : 'father';
        return {
            intent: 'find_parents',
            confidence: 0.88,
            entities: {
                parentType,
                targetName: makeNameAlternatives(normalizedMatch[2]),
            },
        };
    }
    const match = text.match(/^(cha mẹ|bố mẹ|ba mẹ|ba má|cha|bố|ba|ông già|mẹ|má|bà già)\s+(?:của\s+)?(.+?)\s+(là\s+ai|tên\s+gì)?$/i);
    if (!match) return null;

    const normalizedType = normalizeText(match[1]);
    return {
        intent: 'find_parents',
        confidence: 0.86,
        entities: {
            parentType: /^(cha|bo|ba) (me|ma)$/.test(normalizedType)
                ? 'both'
                : normalizedType.includes('me') || normalizedType.includes('ma')
                    ? 'mother'
                    : 'father',
            targetName: makeNameAlternatives(match[2]),
        },
    };
}

module.exports = {
    parseChildStatus,
    parseChildren,
    parseSpouse,
    parseParents,
};
