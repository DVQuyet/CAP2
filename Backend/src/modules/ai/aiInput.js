function normalizeText(value, maxLength = null) {
    const text = String(value || '').trim();
    if (!text) return null;
    return maxLength ? text.slice(0, maxLength) : text;
}

function validIsoDate(value) {
    const text = normalizeText(value, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(text || '') ? text : null;
}

module.exports = { normalizeText, validIsoDate };
