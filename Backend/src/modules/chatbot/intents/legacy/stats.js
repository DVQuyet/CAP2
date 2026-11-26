// Parser ý định: đếm con cháu, xếp hạng tuổi và đời, thống kê, cùng đời, tổ tiên, đời thứ mấy.
// Chuyển nguyên văn từ intentParserService.js (bước L7); bản cũ, giữ tới L14.
const { normalizeText } = require('../../memberSearchService');
const { SELF_WORD_PATTERN, stripQuestionNoise, makeNameAlternatives } = require('../shared');

const CLAN_SUBJECTS = new Set(['dong ho', 'ho', 'gia pha', 'ho toc', 'dong toc', 'ca ho', 'dong ho minh', 'ho minh', 'dong ho nay', 'ho nay', 'gia pha nay', 'dong ho toi', 'ho toi']);

// "Nhánh của ông Bình có bao nhiêu người?", "Con cháu của X có bao nhiêu người cả trai lẫn gái?"
function parseDescendantCount(message) {
    const text = stripQuestionNoise(message);
    const match = text.match(/^(?:nhánh|nhanh|con cháu|con chau|hậu duệ|hau due|dòng dõi|dong doi)\s+(?:của|cua)\s+(.+?)\s+(?:có|co)\s+(?:bao nhiêu|bao nhieu|mấy|may)\s+(?:người|nguoi)(?:\s+.*)?$/i);
    if (!match) return null;
    // Bỏ phần mô tả thêm sau tên: "ông bình sinh năm 1940".
    const name = match[1].replace(/\s+(?:sinh|sanh|mất|mat)\s+(?:năm|nam)\s+\d{3,4}$/i, '').trim();
    if (!name || new RegExp('^' + SELF_WORD_PATTERN + '$', 'i').test(name)) return null;
    return { intent: 'descendant_count', confidence: 0.82, entities: { targetName: makeNameAlternatives(name) } };
}

function parseAgeRanking(message) {
    const normalized = normalizeText(stripQuestionNoise(message));
    const oldest = /\b(lon tuoi nhat|cao tuoi nhat|gia nhat|nhieu tuoi nhat|cao nien nhat)\b/.test(normalized);
    const youngest = /\b(nho tuoi nhat|tre nhat|it tuoi nhat|be nhat)\b/.test(normalized);
    if (!oldest && !youngest) return null;
    return {
        intent: 'stats_count',
        confidence: 0.86,
        entities: { metric: oldest ? 'oldest_living' : 'youngest_living', generation: null },
    };
}

// "Đời nào đông người nhất?"
function parseGenerationRanking(message) {
    const normalized = normalizeText(stripQuestionNoise(message));
    if (!/\b(doi|the he) nao (dong|nhieu)( nguoi)?( nhat)?\b/.test(normalized) && !/\b(doi|the he) (dong|nhieu nguoi) nhat\b/.test(normalized)) return null;
    return { intent: 'stats_count', confidence: 0.86, entities: { metric: 'largest_generation', generation: null } };
}

function parseStatsCount(message) {
    const normalized = normalizeText(stripQuestionNoise(message));
    if (/\bthuoc\s+(?:doi|the he)\b/.test(normalized) && /\bmay\b/.test(normalized)) return null;
    // "Tôi đời thứ mấy" hỏi đời của một người; "Tôi có mấy anh chị em/con" là tra xưng hô.
    if (/\b(doi thu may|the he thu may)\b/.test(normalized)) return null;
    // "X sinh năm bao nhiêu": hỏi năm sinh/mất của một người ("năm" không dấu trùng "nam" giới tính).
    if (/\b(sinh|mat|qua doi)\s+nam\b/.test(normalized) || /\bnam\s+(sinh|mat)\b/.test(normalized)) return null;
    if (/^(toi|minh|tui)\s+co\s+(may|bao nhieu)\s+/.test(normalized)) return null;
    const asksCount = /\b(co bao nhieu|bao nhieu|may|so luong|tong so|thong ke|dem)\b/.test(normalized);
    const inFamilyScope = /\b(gia pha|dong ho|ho toc|thanh vien|nguoi|doi|the he|chi|nhanh|nam|nu|con song|da mat|qua doi)\b/.test(normalized);
    if (!asksCount || !inFamilyScope) return null;

    const generationMatch = normalized.match(/\b(?:doi|doi thu|the he|the he thu)\s*(?:thu\s*)?(\d{1,3})\b/);
    const generation = generationMatch ? Number(generationMatch[1]) : null;
    const metric = /\b(da mat|qua doi|da khuat|tu tran)\b/.test(normalized)
        ? 'deceased_count'
        : /\b(con song|dang song|con tai the)\b/.test(normalized)
            ? 'living_count'
            : /\b(nam va nu|nam nu|bao nhieu nam|bao nhieu nu|may nam|may nu|gioi tinh)\b/.test(normalized)
                ? 'gender_count'
                : /\b(chi|nhanh)\b/.test(normalized)
        ? 'branch_count'
        : /\b(doi|the he)\b/.test(normalized) && !generation
            ? 'generation_count'
            : 'member_count';

    return {
        intent: 'stats_count',
        confidence: generation ? 0.92 : 0.88,
        entities: {
            metric,
            generation: Number.isFinite(generation) && generation > 0 ? generation : null,
        },
    };
}

// Tên người sau "với/của"; "tôi/mình" hoặc không có tên nghĩa là chính người đang hỏi.
function extractSubjectAfterPreposition(text) {
    const match = String(text || '').match(/(?:\bvới\b|\bvoi\b|\bcủa\b|\bcua\b)\s+(.+)$/i);
    const raw = match
        ? stripQuestionNoise(match[1])
            .replace(/\s+(là ai|la ai|là những ai|la nhung ai|gồm những ai|gom nhung ai|gồm ai|gom ai|là gì|la gi|tên gì|ten gi)$/i, '')
            .trim()
        : '';
    if (raw && CLAN_SUBJECTS.has(normalizeText(raw))) return { source: 'clan', targetName: [] };
    if (!raw || /^(tôi|toi|mình|minh|em|con|cháu|chau|tui)$/i.test(raw) || /^(toi|minh)$/.test(normalizeText(raw))) {
        return { source: 'current_member', targetName: [] };
    }
    return { source: 'named_person', targetName: makeNameAlternatives(raw) };
}

function parseSameGeneration(message) {
    const text = stripQuestionNoise(message);
    const normalized = normalizeText(text);
    if (!/\b(cung doi|cung the he|ngang doi|ngang the he)\b/.test(normalized)) return null;
    return {
        intent: 'same_generation',
        confidence: 0.84,
        entities: extractSubjectAfterPreposition(text),
    };
}

function parseAncestors(message) {
    const text = stripQuestionNoise(message);
    const normalized = normalizeText(text);
    if (!/\b(to tien|thuy to|tien nhan|ong to|cu to)\b/.test(normalized)) return null;
    if (/\b(gio|ngay gio|ky nhat)\b/.test(normalized)) return null;
    const subject = extractSubjectAfterPreposition(text);
    // "Thủy tổ dòng họ là ai", "Cụ tổ là ai": hỏi người lập dòng họ, không phải tổ tiên riêng của người hỏi.
    if (/\b(thuy to|ong to|cu to)\b/.test(normalized) && subject.source !== 'named_person') {
        return { intent: 'list_ancestors', confidence: 0.86, entities: { source: 'clan', targetName: [] } };
    }
    return {
        intent: 'list_ancestors',
        confidence: 0.84,
        entities: subject,
    };
}

function parseGeneration(message) {
    const text = stripQuestionNoise(message);
    const normalized = normalizeText(text);
    if (!normalized.includes('doi thu') && !normalized.includes('the he') && !normalized.includes('generation')) return null;

    // Hỏi về chính người hỏi: "tôi thuộc thế hệ nào", "thế hệ của tôi là đời nào", "đời của tôi là đời thứ mấy".
    // Chỉ khi "tôi" đứng ngay đầu cụm; "ông nội tôi thuộc đời thứ mấy" vẫn là hỏi về ông nội.
    if (/^(?:(?:toi|tui)\s+(?:thuoc\s+|o\s+)?(?:doi|the he)\b|(?:doi|the he)\s+cua\s+(?:toi|tui)\b)/.test(normalized)) {
        return { intent: 'find_generation', confidence: 0.84, entities: { targetName: [], source: 'current_member' } };
    }

    let withoutQuestion = text
        .replace(/\s*(thuộc|thuoc)?\s*(đời|doi|thế hệ|the he)\s*(thứ|thu)?\s*mấy.*$/i, '')
        .replace(/^người\s+này$/i, '')
        .trim();
    if (normalizeText(withoutQuestion) === normalized) {
        withoutQuestion = normalized
            .replace(/\s*(thuoc\s*)?(doi|the he)\s*(thu\s*)?may.*$/i, '')
            .replace(/^nguoi nay$/i, '')
            .trim();
    }

    if (new RegExp(`^${SELF_WORD_PATTERN}$`, 'i').test(withoutQuestion)) withoutQuestion = '';
    return {
        intent: 'find_generation',
        confidence: 0.84,
        entities: {
            targetName: withoutQuestion ? makeNameAlternatives(withoutQuestion) : [],
            source: withoutQuestion ? 'named_person' : 'current_member',
        },
    };
}

module.exports = {
    parseDescendantCount,
    parseAgeRanking,
    parseGenerationRanking,
    parseStatsCount,
    parseSameGeneration,
    parseAncestors,
    parseGeneration,
};
