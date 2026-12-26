// Đọc id người trong gói tin socket. Client gửi được mọi kiểu dữ liệu (null, mảng, object lạ), mà Socket.IO không bắt lỗi
// ném ra trong handler đồng bộ: một lỗi ở đây sẽ dừng cả tiến trình. Trả null khi không đọc được id hợp lệ.
function personIdOf(payload) {
    const raw = payload?.person_id || payload?.personId;
    if (typeof raw !== 'number' && typeof raw !== 'string') return null;
    const id = Number(raw);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

module.exports = { personIdOf };
