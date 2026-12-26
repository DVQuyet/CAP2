const { vietnamToday } = require('../../shared/utils/vietnamDate');
function validDate(value) {
    if (value instanceof Date) return Number.isFinite(value.getTime());
    if (typeof value !== 'string') return false;
    if (!/^\d{4}-\d{2}-\d{2}(?:[ T](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/.test(value)) return false;
    const day = value.slice(0, 10);
    const date = new Date(day);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}
// created_at là thời điểm: giờ ghi trong file là giờ Việt Nam (exceljs trả ô ngày giờ bằng giờ UTC). Chỉ có ngày thì giữ ngày.
function expenseMoment(value) {
    const text = value instanceof Date ? value.toISOString().slice(0, 19) : value.replace(' ', 'T');
    const [day, time] = text.split('T');
    return !time || /^00:00(:00)?$/.test(time) ? day : new Date(`${text}+07:00`);
}

function prepareImport(clanId, data) {
    const income = [];
    const expenses = [];
    for (const row of data) {
        if (row.type !== 'income' && row.type !== 'expense') continue;

        const date = row.date ?? (row.type === 'income' ? vietnamToday() : new Date());
        const amount = Number(row.amount);
        // Cả hai bảng dùng DECIMAL(15,2). Không để DB tự làm tròn số tiền.
        if (!/^\d{1,13}(\.\d{1,2})?$/.test(String(row.amount).trim()) || amount <= 0 || !validDate(date)) {
            return null;
        }
        const note = row.note == null ? null : String(row.note);
        if (row.type === 'income') {
            if (note && Buffer.byteLength(note) > 65535) return null;
            income.push([clanId, amount, date, note, 'approved', 'Excel']);
        } else {
            const category = String(row.category || 'Khác');
            if (!note?.trim() || note.length > 255 || category.length > 100) return null;
            expenses.push([clanId, amount, row.date == null ? date : expenseMoment(date), note, category]);
        }
    }
    return { income, expenses };
}

module.exports = { prepareImport };
