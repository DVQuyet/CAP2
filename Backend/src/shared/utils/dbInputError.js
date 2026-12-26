// DB từ chối chính giá trị người dùng gửi (ngày không có thật, chữ dài hơn cột, số vượt phạm vi cột):
// đó là lỗi nhập, trả 400 kèm thông báo chung, không để thành lỗi máy chủ 500.
const INPUT_ERROR_CODES = new Set([
    'ER_TRUNCATED_WRONG_VALUE', 'ER_TRUNCATED_WRONG_VALUE_FOR_FIELD', 'ER_DATA_TOO_LONG',
    'ER_WARN_DATA_OUT_OF_RANGE', 'WARN_DATA_TRUNCATED',
]);

const isDbInputError = (error) => INPUT_ERROR_CODES.has(error?.code);

const sendDbInputError = (res) => res.status(400).json({
    success: false,
    message: 'Dữ liệu chưa hợp lệ: ngày phải có thật, nội dung không được quá dài và số không được quá lớn.',
});

module.exports = { isDbInputError, sendDbInputError };
