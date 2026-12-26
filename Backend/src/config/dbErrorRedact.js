// mysql2 gắn vào lỗi câu SQL đã ghép giá trị (error.sql): có thể chứa mã băm mật khẩu, email, nội dung bài, cả tệp tải lên.
// Nhiều nơi ghi log nguyên đối tượng lỗi, nên thay ngay ở lớp DB bằng câu mẫu còn dấu ?.
const MAX_LENGTH = 500;

function templateOf(sql) {
    const text = typeof sql === 'string' ? sql : sql?.sql;
    return typeof text === 'string' ? text.slice(0, MAX_LENGTH) : undefined;
}

// Câu báo trùng khóa mang cả giá trị bị trùng (email, số điện thoại): "Duplicate entry 'a@b.vn' for key 'accounts.email'".
// Giữ tên khóa và mã lỗi để nơi bắt lỗi vẫn biết trùng trường nào. Giá trị có thể chứa dấu nháy và cả chữ " for key ",
// nên cắt tới chỗ " for key " cuối cùng; chỉ tìm chuỗi thường, không dùng regex.
const DUP_START = "Duplicate entry '";
const DUP_KEY = "' for key ";
const HIDDEN = '[đã ẩn]';

function hideDuplicateValue(text) {
    if (typeof text !== 'string') return text;
    const start = text.indexOf(DUP_START);
    if (start < 0) return text;
    const head = text.slice(0, start + DUP_START.length);
    const end = text.lastIndexOf(DUP_KEY);
    // Không thấy phần tên khóa (câu bị cắt): bỏ hết phần sau, thà mất tên khóa còn hơn để lọt giá trị.
    if (end < head.length) return `${head}${HIDDEN}'`;
    return `${head}${HIDDEN}${text.slice(end, end + MAX_LENGTH)}`;
}

function redactDuplicateEntry(error) {
    const original = error.message;
    for (const field of ['message', 'sqlMessage']) {
        if (typeof error[field] === 'string') error[field] = hideDuplicateValue(error[field]);
    }
    // error.stack đã chép sẵn câu báo cũ ở dòng đầu; console.error(error) in stack nên phải thay cả ở đây.
    if (typeof original === 'string' && original !== error.message && typeof error.stack === 'string') {
        error.stack = error.stack.split(original).join(error.message);
    }
}

function redactDbError(error, sql) {
    if (!error || typeof error !== 'object') return error;
    if ('sql' in error) error.sql = templateOf(sql);
    if (error.code === 'ER_DUP_ENTRY' || error.errno === 1062) redactDuplicateEntry(error);
    return error;
}

module.exports = { redactDbError };
