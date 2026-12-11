// mysql2 trả cột DATE là đối tượng Date (không bật dateStrings), còn dữ liệu đo dùng chuỗi 'YYYY-MM-DD'.
// Chạy vài câu trên dữ liệu đã đổi sang Date để bắt chỗ đọc ngày như chuỗi.
const test = require('node:test');
const assert = require('node:assert');
const { ask, DATASETS } = require('../scripts/chatbot-e2e-check');

const toDate = (value) => {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : value;
};
for (const row of DATASETS.dinh.people) {
    row.birth_date = toDate(row.birth_date);
    row.death_date = toDate(row.death_date);
}

const answerOf = async (question, session) => String((await ask(question, session, 'dinh')).body.answer || '');
const WEEKDAY = /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) /;

test('liệt kê một đời: có năm sinh và xếp theo năm sinh', async () => {
    const answer = await answerOf('Đời thứ 4 có những ai?', 'date-1');
    assert.match(answer, /Đinh Văn Quyết \(1995\), Đinh Thị Linh \(1998\), Đinh Văn Nam \(2000\), Bùi Thị Mai \(2001\)/);
});

test('bên nội: người cùng nhóm xếp theo năm sinh, không theo tên thứ trong tuần', async () => {
    const answer = await answerOf('Bên nội tôi có những ai?', 'date-2');
    assert.match(answer, /Cụ nội \(2\): Đinh Công Thành, Nguyễn Thị Lựu/); // chưa ghi ngày sinh thì xếp sau
    assert.match(answer, /Chú họ \(3\): Phạm Minh Tuấn, Đinh Văn Lâm, Đinh Văn Phúc/);
});

test('hỏi về một người: không lộ chuỗi ngày kiểu máy', async () => {
    for (const [index, question] of ['Đinh Văn Bình là ai?', 'Ông nội tôi là ai?', 'Chú Lâm là ai?', 'Đinh Văn Hùng là ai?'].entries()) {
        const answer = await answerOf(question, `date-3-${index}`);
        assert.doesNotMatch(answer, WEEKDAY, question);
    }
});
