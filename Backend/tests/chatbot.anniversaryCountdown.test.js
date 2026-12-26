// "Giỗ ông nội còn bao nhiêu ngày nữa?" (L15): parser intents/anniversaryCountdown.js (cả hai chế độ cờ)
// và phần đếm ngày ở anniversaryDates.js với "hôm nay" cố định.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseAnniversaryCountdown } = require('../src/modules/chatbot/intents/anniversaryCountdown');
const intentParser = require('../src/modules/chatbot/intentParserService');
const { anniversaryAnswerFor, daysUntil } = require('../src/modules/chatbot/anniversaryDates');

const NOW = new Date(2026, 9, 15, 9, 0, 0); // 15/10/2026, giờ địa phương

test('câu hỏi còn bao nhiêu ngày đến giỗ: người hỏi theo xưng hô hoặc theo tên', () => {
    const kin = parseAnniversaryCountdown('Giỗ ông nội còn bao nhiêu ngày nữa?');
    assert.equal(kin.intent, 'person_anniversary');
    assert.deepEqual(kin.entities, { source: 'kinship', kinshipTerm: 'ông nội', countdown: true });
    const named = parseAnniversaryCountdown('Còn mấy ngày nữa đến giỗ cụ Thành?');
    assert.equal(named.entities.source, 'named_person');
    assert.ok(named.entities.targetName.includes('Thành'));
    assert.equal(parseAnniversaryCountdown('bao giờ đến giỗ bà nội').entities.kinshipTerm, 'bà nội');
    assert.equal(parseAnniversaryCountdown('gio ong noi con bao nhieu ngay nua').entities.kinshipTerm, 'ông nội', 'không dấu');
    assert.equal(parseAnniversaryCountdown('Chừng nào tới đám giỗ ông nội?').entities.kinshipTerm, 'ông nội', 'Nam: chừng nào, đám giỗ');
    assert.equal(parseAnniversaryCountdown('Giỗ ông nội tôi còn mấy bữa nữa?').entities.countdown, true, 'Nam: bữa');
    assert.equal(parseAnniversaryCountdown('Còn mấy hôm nữa tới giỗ cụ Đinh Công Thành?').entities.source, 'named_person', 'Bắc: hôm');
});

test('không bắt nhầm', () => {
    assert.equal(parseAnniversaryCountdown('Giỗ ông nội là ngày nào?'), null, 'câu hỏi ngày giỗ thường');
    assert.equal(parseAnniversaryCountdown('Bao giờ đến sinh nhật bố?'), null);
    assert.equal(parseAnniversaryCountdown('bao giờ đến giỗ tổ'), null, 'giỗ tổ là sự kiện chung');
    assert.equal(parseAnniversaryCountdown('Còn mấy ngày nữa đến Tết?'), null);
});

test('cả hai chế độ cờ đều đưa câu đếm ngày vào handler ngày giỗ', () => {
    const saved = process.env.CHATBOT_ACCENT_FIRST;
    try {
        for (const flag of ['0', '1']) {
            process.env.CHATBOT_ACCENT_FIRST = flag;
            const parsed = intentParser.parse('Còn mấy ngày nữa đến giỗ cụ Thành?');
            assert.equal(parsed.intent, 'person_anniversary', `cờ "${flag}"`);
            assert.equal(parsed.entities.countdown, true);
        }
    } finally {
        if (saved === undefined) delete process.env.CHATBOT_ACCENT_FIRST;
        else process.env.CHATBOT_ACCENT_FIRST = saved;
    }
});

test('đếm ngày theo lịch, không theo giờ', () => {
    assert.equal(daysUntil('2026-10-15', NOW), 0);
    assert.equal(daysUntil('2026-11-21', NOW), 37);
    assert.equal(daysUntil('2027-04-16', NOW), 183);
    assert.equal(daysUntil('2026-10-16', new Date('2026-10-15T23:59:00+07:00')), 1);
});

test('câu trả lời: số ngày, ngày âm, ngày dương lần tới; hôm nay; người còn sống; thiếu dữ liệu', () => {
    const recorded = { id: 1, display_name: 'Đinh Công Thành', is_living: 0, death_anniversary_lunar: '03-10' };
    assert.equal(
        anniversaryAnswerFor(recorded, { countdown: true, now: NOW }),
        'Còn 183 ngày nữa đến giỗ Đinh Công Thành: ngày 10/3 âm lịch, lần tới rơi vào 16/04/2027 dương lịch.'
    );
    const fromDeathDate = { id: 3, display_name: 'Đinh Văn Hòa', is_living: 0, death_date: '1999-11-20', death_date_precision: 'exact' };
    assert.equal(
        anniversaryAnswerFor(fromDeathDate, { countdown: true, now: NOW }),
        'Còn 37 ngày nữa đến giỗ Đinh Văn Hòa: ngày 13/10 âm lịch, lần tới rơi vào 21/11/2026 dương lịch.'
    );
    assert.equal(
        anniversaryAnswerFor(fromDeathDate, { countdown: true, now: new Date(2026, 10, 21, 8, 0) }),
        'Hôm nay (21/11/2026) là ngày giỗ của Đinh Văn Hòa (ngày 13/10 âm lịch).'
    );
    assert.equal(
        anniversaryAnswerFor(fromDeathDate, { now: NOW }),
        'Ngày giỗ của Đinh Văn Hòa là ngày 13/10 âm lịch; lần tới rơi vào 21/11/2026 dương lịch.',
        'câu hỏi ngày giỗ thường giữ nguyên'
    );
    assert.equal(anniversaryAnswerFor({ id: 5, display_name: 'Đinh Văn Bình', is_living: 1 }, { countdown: true, now: NOW }), 'Đinh Văn Bình còn sống nên chưa có ngày giỗ.');
    assert.equal(anniversaryAnswerFor({ id: 6, display_name: 'Trần Thị Lan', is_living: 0 }, { countdown: true, now: NOW }), 'Gia phả chưa ghi ngày mất hoặc ngày giỗ của Trần Thị Lan.');
});
