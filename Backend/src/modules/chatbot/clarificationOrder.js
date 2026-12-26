const { sameAt, hasVietnameseMarks, tokenize } = require('./text/vietnameseText');
const { pattern } = require('./text/pattern');

const ORDER_PREFIX = pattern('^(?:(?:tôi )?chọn |là )?(?<marker>(?:người |số )?(?:thứ )?)(?<core>.+)$');
const ORDINALS = [['nhất', 1], ['đầu tiên', 1], ['hai', 2], ['ba', 3], ['tư', 4], ['bốn', 4], ['năm', 5]];

// Chỉ so gần đúng số thứ tự khi gõ không dấu, tránh nhận tên "Hải" thành "hai".
function pickByOrder(text, options) {
    const { marker, core } = ORDER_PREFIX.match(text)?.groups ?? { core: text };
    const numeric = /^\d{1,2}$/.test(core);
    const plain = !hasVietnameseMarks(core);
    const ordinal = numeric ? Number(core) : ORDINALS.find(([word]) => core === word || (plain && sameAt(core, word)))?.[1];
    const option = options[ordinal - 1];
    if (!option) return null;

    // "hai" có thể chỉ Hải hoặc người thứ hai. Giữ cả hai cách hiểu để người hỏi chọn lại.
    if (!numeric && !marker) {
        const matches = options.filter((item) => {
            const name = tokenize(item.label).at(-1)?.lower;
            return item === option || (name && (plain ? sameAt(core, name) : core === name));
        });
        if (matches.length > 1) return { status: 'ambiguous', options: matches, reason: 'ambiguous_name' };
    }
    return { status: 'chosen', option, reason: 'selected_by_index' };
}

module.exports = { pickByOrder };
