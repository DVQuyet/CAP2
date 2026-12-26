const { pattern } = require('./text/pattern');

const CONTRAST = pattern('^không phải (?<old>.+?)(?:,? mà là|, là|,? ý (?:tôi|mình) là) (?<next>.+)$');
const REJECT = pattern('^không phải(?: .+)?$');
const INTENDED = pattern('^(?:(?:không|(?:tôi|mình) (?:chọn|nói|gõ) nhầm),? )?ý (?:tôi|mình) là (?<next>.+)$');

// Chỉ đưa vế khẳng định cho bộ chọn. Nếu chỉ phủ định thì giữ câu hỏi để người dùng chọn lại.
function correction(message) {
    const text = String(message || '').normalize('NFC').trim().replace(/[?.!]+$/, '').trim();
    const found = CONTRAST.match(text) || INTENDED.match(text);
    if (found) return found.groups;
    return REJECT.match(text) ? { next: null } : null;
}

module.exports = { correction };
