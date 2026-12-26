// Schema thu, chi và báo nộp quỹ.
const { validate, v } = require('../validate');
const { nullableId, amount } = require('./fields');

// ---- Quỹ ----
// method là chuỗi tự do ('Tiền mặt', 'Chuyển khoản'...) nên chỉ giới hạn độ dài.
const method = () => v.string({ max: 50, label: 'phương thức' });
const dateLike = () => v.date({ allowTime: true, label: 'ngày' });
const fundIncome = validate({
    body: {
        amount: amount(),
        note: v.string({ max: 1000, label: 'ghi chú' }),
        method: method(),
        date: dateLike(),
        person_id: nullableId('người nộp'),
        event_id: nullableId('sự kiện'),
        campaign_id: nullableId('đợt quỹ'),
    },
});
const fundExpense = validate({
    body: {
        amount: amount(),
        note: v.string({ required: true, max: 1000, label: 'nội dung chi' }),
        method: method(),
        category: v.string({ max: 100, label: 'loại chi' }),
        date: dateLike(),
        event_id: nullableId('sự kiện'),
        campaign_id: nullableId('đợt quỹ'),
        recipient_person_id: nullableId('người nhận'),
        recipient_note: v.string({ max: 1000, label: 'ghi chú người nhận' }),
        status: v.enum(['pending', 'approved', 'rejected'], { label: 'trạng thái' }),
    },
});
const fundReportPayment = validate({
    body: {
        amount: amount(),
        note: v.string({ max: 1000, label: 'ghi chú' }),
        method: method(),
        campaign_id: nullableId('đợt quỹ'),
    },
});

module.exports = {
    fundIncome, fundExpense, fundReportPayment,
};
