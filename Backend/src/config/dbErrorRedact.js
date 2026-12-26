// mysql2 gắn vào lỗi câu SQL đã ghép giá trị (error.sql): có thể chứa mã băm mật khẩu, email, nội dung bài, cả tệp tải lên.
// Nhiều nơi ghi log nguyên đối tượng lỗi, nên thay ngay ở lớp DB bằng câu mẫu còn dấu ?.
const MAX_LENGTH = 500;

function templateOf(sql) {
    const text = typeof sql === 'string' ? sql : sql?.sql;
    return typeof text === 'string' ? text.slice(0, MAX_LENGTH) : undefined;
}

function redactDbError(error, sql) {
    if (error && typeof error === 'object' && 'sql' in error) error.sql = templateOf(sql);
    return error;
}

module.exports = { redactDbError };
