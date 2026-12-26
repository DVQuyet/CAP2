// Đọc đối tượng JSON trong câu trả lời của LLM: bỏ code fence, bỏ lời dẫn quanh {...}.
// Trả null khi không đọc được (câu bị cắt giữa chừng, không phải JSON) để nơi gọi phân biệt với kết quả rỗng thật.
function parseModelJson(value) {
    const clean = String(value || '').replace(/```json/gi, '').replace(/```/g, '').trim();
    if (!clean) return null;
    try {
        return JSON.parse(clean);
    } catch (_) {
        const start = clean.indexOf('{');
        const end = clean.lastIndexOf('}');
        if (start < 0 || end <= start) return null;
        try { return JSON.parse(clean.slice(start, end + 1)); } catch (_error) { return null; }
    }
}

// Câu trả lời có vẻ là JSON (đọc không được thì là JSON hỏng, đừng coi như văn bản thường).
const looksLikeJson = (value) => /\{\s*"/.test(String(value || ''));

module.exports = { parseModelJson, looksLikeJson };
