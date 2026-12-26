// Trường dùng chung của các nhóm schema trong thư mục này.
const { v } = require('../validate');

const EMAIL_MAX = 254;
const PASSWORD_MAX = 128;
const TEXT_BYTES = 65535; // cột TEXT tính theo byte, chữ có dấu tốn 2-3 byte
const AMOUNT_MAX = 1000000000000; // 1 nghìn tỷ, đủ rộng cho quỹ dòng họ

// Mật khẩu so sánh nguyên văn nên không trim; đếm code point như passwordPolicy (chỉ nới so với UTF-16, mật khẩu cũ vẫn qua).
const password = (o) => v.string({ trim: false, codePoints: true, max: PASSWORD_MAX, label: 'mật khẩu', ...o });
const name = (label, max = 100) => v.string({ max, label });
// Id tuỳ chọn: chấp nhận null/''/0 (nghĩa là "không có") để không phá client cũ.
const nullableId = (label) => v.int({ min: 0, label });
const amount = () => v.int({ required: true, min: 1, max: AMOUNT_MAX, label: 'số tiền', message: 'Số tiền phải lớn hơn 0.' });

module.exports = { EMAIL_MAX, TEXT_BYTES, password, name, nullableId, amount };
