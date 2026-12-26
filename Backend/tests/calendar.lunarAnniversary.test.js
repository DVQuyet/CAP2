// Ngày giỗ của một năm âm: mất ngày 30 gặp tháng thiếu thì giỗ ngày 29 (không sang mùng 1 tháng sau, nhất là 30 tháng Chạp
// không được rơi vào mùng 1 Tết); mất tháng nhuận thì giỗ theo tháng thường, năm nào cũng có.
const test = require('node:test');
const assert = require('node:assert/strict');
const calendar = require('../src/modules/calendar/calendar.controller');
const { anniversaryInLunarYear, nextAnniversary, shiftNote } = require('../src/modules/calendar/lunarAnniversary');
const { anniversaryAnswerFor } = require('../src/modules/chatbot/anniversaryDates');
const { firstAnniversaryAnswer } = require('../src/modules/chatbot/firstAnniversaryHandler');

const lunarOf = (iso) => calendar.solarIsoToLunar(iso);

test('30 tháng Chạp năm tháng Chạp thiếu: giỗ ngày 29 tháng Chạp, không phải mùng 1 Tết', () => {
    for (const lunarYear of [2024, 2025, 2026]) {
        const found = anniversaryInLunarYear({ day: 30, month: 12 }, lunarYear);
        const back = lunarOf(found.iso);
        assert.deepEqual([back.day, back.month, back.year, back.leap], [29, 12, lunarYear, 0], `năm âm ${lunarYear}`);
        assert.equal(found.shiftedFromDay, 30);
        assert.match(shiftNote(found), /chỉ có 29 ngày/);
    }
    assert.equal(anniversaryInLunarYear({ day: 30, month: 12 }, 2025).iso, '2026-02-16', 'trước mùng 1 Tết Bính Ngọ 17/02/2026 một ngày');
});

test('tháng đủ thì giữ nguyên ngày 30; ngày thường không bị đổi', () => {
    let full = 0;
    for (let lunarYear = 2020; lunarYear <= 2035; lunarYear += 1) {
        for (let month = 1; month <= 12; month += 1) {
            const found = anniversaryInLunarYear({ day: 30, month }, lunarYear);
            const back = lunarOf(found.iso);
            assert.equal(back.month, month, `${month}/${lunarYear} vẫn trong tháng ${month}`);
            assert.equal(back.leap, 0);
            assert.equal(back.day, found.shiftedFromDay ? 29 : 30);
            if (!found.shiftedFromDay) full += 1;
        }
    }
    assert.ok(full > 60, 'có cả tháng đủ lẫn tháng thiếu trong 16 năm');
    const plain = anniversaryInLunarYear({ day: 15, month: 7 }, 2026);
    assert.equal(plain.iso, calendar.convertLunar2SolarDate(15, 7, 2026, 0, 7));
    assert.equal(plain.shiftedFromDay, null);
    assert.equal(shiftNote(plain), '');
});

test('năm có tháng nhuận trùng tên: lấy tháng thường, không lấy tháng nhuận', () => {
    // Năm Ất Tỵ 2025 nhuận tháng 6.
    const found = anniversaryInLunarYear({ day: 10, month: 6 }, 2025);
    assert.equal(found.iso, '2025-07-04');
    assert.equal(lunarOf(found.iso).leap, 0);
});

test('đầu vào hỏng trả null', () => {
    assert.equal(anniversaryInLunarYear({ day: 31, month: 1 }, 2026), null);
    assert.equal(anniversaryInLunarYear({ day: 10, month: 13 }, 2026), null);
    assert.equal(anniversaryInLunarYear(null, 2026), null);
});

test('lần giỗ sắp tới tính cả hôm nay, bỏ lần đã qua', () => {
    assert.equal(nextAnniversary({ day: 30, month: 12 }, '2026-02-16').iso, '2026-02-16');
    assert.equal(nextAnniversary({ day: 30, month: 12 }, '2026-02-17').iso, '2027-02-05');
});

test('trợ lý: giỗ 30 tháng Chạp báo ngày 29 và nói lý do', () => {
    const person = { id: 1, display_name: 'Đinh Văn Hòa', is_living: 0, death_anniversary_lunar: '12-30' };
    const answer = anniversaryAnswerFor(person, { now: new Date(2026, 0, 10, 9, 0, 0) });
    assert.match(answer, /30\/12 âm lịch/);
    assert.match(answer, /16\/02\/2026/);
    assert.match(answer, /chỉ có 29 ngày/);
});

test('trợ lý: giỗ đầu của người mất 30 âm gặp năm sau tháng thiếu', () => {
    // 28/01/2025 dương = 29/12 Giáp Thìn; lấy ngày mất 30 âm ở một tháng đủ rồi kiểm năm sau.
    let death = null;
    for (let month = 1; month <= 12 && !death; month += 1) {
        const iso = calendar.convertLunar2SolarDate(30, month, 2024, 0, 7);
        const back = lunarOf(iso);
        const nextYear = anniversaryInLunarYear({ day: 30, month }, 2025);
        if (back.day === 30 && back.month === month && nextYear.shiftedFromDay) death = { iso, month };
    }
    assert.ok(death, 'tìm được tháng đủ năm 2024 mà năm 2025 thiếu');
    const person = { id: 2, display_name: 'Đinh Thị Mai', is_living: 0, death_date: death.iso, death_date_precision: 'exact' };
    const answer = firstAnniversaryAnswer(person, new Date(2025, 0, 1, 9, 0, 0));
    assert.match(answer, new RegExp(`ngày 29/${death.month} âm lịch năm 2025`));
    assert.match(answer, /chỉ có 29 ngày/);
});
