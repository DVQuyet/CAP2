// Hàm của parser cũ làm việc trên chữ đã bỏ dấu. Chuyển nguyên văn từ intents/shared.js; giữ tới L14.
const { normalizeText } = require('../../memberSearchService');

function normalizeSynonyms(value) {
    return normalizeText(value)
        .replace(/\b(ba|bo|bo de|ong gia|thay)\b/g, 'cha')
        .replace(/\b(ma|me de|ba gia|bu)\b/g, 'me')
        .replace(/\b(vo)\b/g, 'vo')
        .replace(/\b(chong)\b/g, 'chong')
        .replace(/\s+/g, ' ')
        .trim();
}

function cleanExtractedPersonName(value) {
    return String(value || '')
        .replace(/\b(khong|co khong|trong gia pha|gia pha|trong cay|cay|hien tai|ten)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

module.exports = {
    normalizeSynonyms,
    cleanExtractedPersonName,
};
