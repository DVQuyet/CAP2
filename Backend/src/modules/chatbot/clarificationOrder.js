const { sameAt, hasVietnameseMarks } = require('./text/vietnameseText');
const { pattern } = require('./text/pattern');

const ORDER_PREFIX = pattern('^(?:(?:tôi )?chọn |là )?(?:người |số )?(?:thứ )?(?<core>.+)$');
const ORDINALS = [['nhất', 1], ['đầu tiên', 1], ['hai', 2], ['ba', 3], ['tư', 4], ['bốn', 4], ['năm', 5]];

// Chỉ so gần đúng số thứ tự khi gõ không dấu, tránh nhận tên "Hải" thành "hai".
function pickByOrder(text, options) {
    const core = ORDER_PREFIX.match(text)?.groups.core ?? text; // mẫu có dấu: "nguoi thu hai" cũng bỏ được phần đệm
    if (/^\d{1,2}$/.test(core)) return options[Number(core) - 1] || null;
    const ordinal = ORDINALS.find(([word]) => core === word || (!hasVietnameseMarks(core) && sameAt(core, word)));
    return ordinal ? options[ordinal[1] - 1] || null : null;
}

module.exports = { pickByOrder };
