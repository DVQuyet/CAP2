// Đổi ngày âm / dương: hôm nay, Tết, ngày âm bất kỳ, ngày sinh âm của một người.
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeCalendar, describeLunarBirth, vietnamToday } = require('../src/modules/chatbot/lunarDateHandler');

test('nhận câu đổi ngày; câu ý nghĩa và sự kiện giữ nguyên', () => {
    const modes = [
        ['Hôm nay là ngày bao nhiêu âm lịch?', 'today'],
        ['Còn mấy ngày nữa đến Tết?', 'tet'],
        ['Rằm tháng 7 năm nay là ngày nào dương?', 'to_solar'],
        ['Ngày 20/11 là ngày mấy âm?', 'to_lunar'],
        ['Tôi sinh ngày âm lịch nào?', 'birth'],
    ];
    for (const [question, mode] of modes) assert.strictEqual(parser.parse(question).entities.mode, mode, question);
    for (const question of ['Rằm tháng 7 là ngày gì?', 'Hôm nay có giỗ ai?', 'Giỗ cụ Thành ngày dương là ngày nào?']) {
        assert.notStrictEqual(parser.parse(question).intent, 'lunar_date', question);
    }
});

// 15/10/2026 = mùng 6/9 âm; Tết 2027 là 06/02/2027 (lịch Việt Nam).
const NOW = new Date('2026-10-15T09:00:00+07:00');

test('đổi ngày theo lịch Việt Nam', () => {
    assert.match(describeCalendar({ mode: 'today', offset: 0 }, NOW), /15\/10\/2026 dương lịch là ngày 6\/9 âm lịch năm 2026/);
    assert.match(describeCalendar({ mode: 'tet' }, NOW), /06\/02\/2027.*còn 114 ngày/);
    assert.match(describeCalendar({ mode: 'to_solar', day: 10, month: 3, year: 'next' }, NOW), /10\/3 âm lịch năm 2027 là 16\/04\/2027/);
    assert.match(describeCalendar({ mode: 'to_lunar', day: 31, month: 2, year: null }, NOW), /Không có ngày 31\/2\/2026/);
    // 23 giờ UTC ngày 14 đã là ngày 15 ở Việt Nam.
    assert.strictEqual(vietnamToday(new Date('2026-10-14T23:00:00Z')), '2026-10-15');
});

test('ngày sinh âm của một người theo độ chính xác ghi trong gia phả', () => {
    assert.match(describeLunarBirth({ display_name: 'A', birth_date: '1940-10-25' }), /ngày 25\/9 âm lịch năm 1940/);
    assert.match(describeLunarBirth({ display_name: 'B', birth_date: '1940-01-01', birth_date_precision: 'year' }), /chưa đổi được/);
    assert.match(describeLunarBirth({ display_name: 'C' }), /chưa ghi ngày sinh/);
});
