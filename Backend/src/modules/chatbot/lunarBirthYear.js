// Năm âm lịch của ngày sinh ghi trong gia phả (sinh trước Tết thì thuộc năm trước), hoặc null khi chưa đủ dữ liệu để chắc.
// Chỉ biết tháng: từ tháng 3 dương thì chắc chắn đã qua Tết; tháng 1, 2 chỉ kết luận khi cả tháng nằm một bên Tết
// (tháng 1/1984 trước Tết 2/2/1984 nên là năm 1983; tháng 1/1985 có Tết 21/1/1985 nên không chắc). Hàm thuần.
const { dateParts, isoDate } = require('./chatbotFormat');

const LAST_TET_MONTH = 2; // Tết luôn rơi vào tháng 1 hoặc tháng 2 dương lịch
const isoOf = (year, month, day) => isoDate(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);

function lunarBirthYear(person, toLunar) {
    const parts = dateParts(person.birth_date);
    const precision = person.birth_date_precision || 'exact';
    if (!parts) return null;
    if (precision === 'exact') return toLunar(isoDate(person.birth_date))?.year || null;
    if (precision !== 'month') return null;
    if (parts.month > LAST_TET_MONTH) return parts.year;
    const lastDay = new Date(Date.UTC(parts.year, parts.month, 0)).getUTCDate();
    const [first, last] = [1, lastDay].map((day) => toLunar(isoOf(parts.year, parts.month, day))?.year);
    return first && first === last ? first : null;
}

module.exports = { lunarBirthYear };
