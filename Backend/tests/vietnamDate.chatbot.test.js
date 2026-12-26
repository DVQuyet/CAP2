const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb } = require('./helpers.mockDb');
const { vietnamToday, vietnamParts, vietnamMidnight } = require('../src/shared/utils/vietnamDate');
const { extractDate } = require('../src/modules/chatbot/eventCommandService');
const { parseEventEditCommand } = require('../src/modules/chatbot/eventEditCommandService');
const { handleEventsIntent } = require('../src/modules/chatbot/dataIntentHandlers');
const { daysUntil, nextAnniversarySolar } = require('../src/modules/chatbot/anniversaryDates');
const { ageOf } = require('../src/modules/chatbot/chatbotFormat');
const { describeBirthday, describeSinceDeath } = require('../src/modules/chatbot/personExtraHandler');
const { describeAgeList } = require('../src/modules/chatbot/ageListHandler');
const { handleMemberList } = require('../src/modules/chatbot/memberListHandler');
const { handleScopedStats } = require('../src/modules/chatbot/scopedStatsHandler');
const { handlePlanEvent } = require('../src/modules/chatbot/eventPlanHandler');
const { buildTimeline, suggestYearEndDates } = require('../src/modules/chatbot/eventPlanTimeline');
const { getSuggestions } = require('../src/modules/chatbot/chatbotSuggestionService');
const { describeCalendar } = require('../src/modules/chatbot/lunarDateHandler');
const engine = require('../src/modules/chatbot/relationshipEngine');
const { todayDayNumber } = require('../src/modules/genealogy/core/dates');
const { buildBookModel } = require('../src/modules/genealogy/bookPdf.model');
const { buildGedcom } = require('../src/modules/genealogy/gedcom.service');

const now = new Date('2026-10-14T18:30:00Z');
const newYear = new Date('2026-12-31T17:00:00Z');
const person = { id: 7, display_name: 'An', birth_date: '2000-10-15', is_living: 1 };
function clock(t, at = now, zone = 'UTC') {
    const original = process.env.TZ;
    process.env.TZ = zone;
    t.after(() => { if (original == null) delete process.env.TZ; else process.env.TZ = original; });
    t.mock.timers.enable({ apis: ['Date'], now: at.getTime() });
}
function graph(t) {
    t.mock.method(engine, 'loadClanGraph', async () => ({ people: new Map([[7, person]]), adjacency: new Map() }));
}

test('VN01 đúng hai phía nửa đêm và mốc giây cho SQL', () => {
    assert.equal(vietnamToday(new Date(newYear.getTime() - 1)), '2026-12-31');
    assert.deepEqual(vietnamParts(newYear), { year: 2027, month: 1, day: 1 });
    assert.equal(vietnamMidnight('2027-01-01'), newYear.getTime() / 1000);
});

for (const [window, instant, from, to] of [
    ['today', now, '2026-10-15', '2026-10-15'],
    ['tomorrow', now, '2026-10-16', '2026-10-16'],
    ['week', now, '2026-10-15', '2026-10-22'],
    ['next_week', new Date('2026-10-18T18:00Z'), '2026-10-26', '2026-11-01'],
    ['month', newYear, '2027-01-01', '2027-01-31'],
    ['next_month', newYear, '2027-02-01', '2027-02-28'],
    [undefined, now, '2026-10-15', '2026-12-14'],
]) {
    test('VN02 khoảng sự kiện ' + window, async (t) => {
        clock(t, instant);
        graph(t);
        const db = createMockDb(() => [[]]);
        const calendar = require('../src/modules/calendar/calendar.controller');
        const query = t.mock.method(calendar, 'buildYearlyPersonEvents', async () => []);
        await handleEventsIntent({ clanId: 1, accountId: 2, parsed: { entities: { window } }, context: {} });
        assert.deepEqual(db.find(/FROM calendar_events/)[0].params, [1, from, to, 2]);
        assert.deepEqual(query.mock.calls[0].arguments[0], { clanId: 1, from, to });
    });
}

test('VN03 đếm ngày theo giờ Việt Nam', (t) => {
    clock(t);
    assert.equal(daysUntil('2026-10-15', now), 0);
    assert.equal(daysUntil('2026-10-14', now), -1);
    assert.equal(daysUntil('2026-10-16', now), 1);
});
test('VN04 lần giỗ tới tính từ ngày Việt Nam', (t) => {
    clock(t);
    const calendar = require('../src/modules/calendar/calendar.controller');
    const lunar = calendar.solarIsoToLunar('2026-10-14');
    assert.ok(nextAnniversarySolar(lunar, now) > '2026-10-15');
});
test('VN05 tạo, sửa lịch và thứ trong tuần khi máy chủ còn ở hôm qua', (t) => {
    clock(t);
    assert.equal(extractDate('hôm nay', now).isoDate, '2026-10-15');
    assert.equal(extractDate('thứ năm', now).isoDate, '2026-10-22');
    assert.equal(extractDate('14/10', now).isoDate, '2027-10-14');
    assert.equal(extractDate('14/10 âm lịch', now, (_, __, y) => y + '-10-14').isoDate, '2027-10-14');
    assert.equal(parseEventEditCommand('dời họp họ sang ngày mai', { now }).changes.date, '2026-10-16');
});
test('VN06 mốc chuẩn bị và gợi ý cuối năm', (t) => {
    clock(t);
    const tasks = buildTimeline({ eventIso: '2026-10-15', now });
    assert.equal(tasks.find(item => item.daysBefore === 1).passed, true);
    assert.equal(tasks.at(-1).passed, false);
    suggestYearEndDates({ now, solarToLunar: iso => { assert.equal(iso, '2026-10-15'); } });
});
test('VN07 gợi ý giỗ và sinh nhật trong 14 ngày', async (t) => {
    clock(t);
    graph(t);
    const query = t.mock.method(require('../src/modules/calendar/calendar.controller'), 'buildYearlyPersonEvents',
        async () => [{ person_id: 7, type: 'birthday', title: 'Sinh nhật An', date: '2026-10-15' }]);
    const list = await getSuggestions({ clanId: 1, now });
    assert.deepEqual(query.mock.calls[0].arguments[0], { clanId: 1, from: '2026-10-15', to: '2026-10-29' });
    assert.equal(list[0].hint, 'còn 0 ngày');
});
test('VN08 tuổi đủ ngày sinh', (t) => {
    clock(t);
    assert.equal(ageOf(person, now).age, 26);
    assert.equal(ageOf({ ...person, is_living: 0, death_date: '2020-10-14' }, now).age, 19);
});
test('VN09 sinh nhật hôm nay', (t) => {
    clock(t);
    assert.match(describeBirthday(person, now), /Hôm nay/);
});
test('VN10 đã mất tròn năm', (t) => {
    clock(t);
    assert.match(describeSinceDeath({ is_living: 0, death_date: '2024-10-15' }, now), /2 năm/);
});
test('VN11 danh sách tròn tuổi đầu năm', (t) => {
    clock(t, newYear);
    const result = describeAgeList([person], { type: 'turning', value: 27 }, { now: newYear });
    assert.equal(result.people.length, 1);
    assert.match(result.answer, /2027/);
});
test('VN12 người cao tuổi nhất', async (t) => {
    clock(t, newYear);
    graph(t);
    assert.match((await handleMemberList({ parsed: { entities: { kind: 'longevity' } } })).answer, /27 tuổi/);
});
test('VN13 tuổi trung bình', async (t) => {
    clock(t, newYear);
    graph(t);
    assert.match((await handleScopedStats({ parsed: { entities: { average: 'age' } } })).answer, /27 tuổi/);
});
test('VN14 kế hoạch mừng thọ chưa chọn ngày', async (t) => {
    clock(t, newYear);
    graph(t);
    t.mock.method(engine, 'getPerson', async () => person);
    const result = await handlePlanEvent({ message: 'Mừng thọ An', turn: { forced: { personId: 7 } },
        parsed: { entities: { kind: 'longevity', who: 'An' } } });
    assert.match(result.answer, /năm 2027 An tròn 27 tuổi/);
});
test('VN15 ngày đối chiếu trong quy tắc gia phả', () => {
    assert.equal(todayDayNumber(now), Date.UTC(2026, 9, 15) / 86400000);
});
test('VN16 ngày lập sách', (t) => {
    clock(t);
    assert.equal(buildBookModel({}, {}, now).generatedOn, '15/10/2026');
});
test('VN17 ngày xuất GEDCOM', () => {
    assert.match(buildGedcom({ now }), /1 DATE 15 OCT 2026/);
});
test('VN18 đếm tới Tết không quy đổi hai lần ở máy chủ phía tây UTC', (t) => {
    clock(t, now, 'America/Los_Angeles');
    assert.match(describeCalendar({ mode: 'tet' }, new Date('2026-02-16T18:00Z')), /chính là hôm nay/);
});
test('VN37 ngày không hợp lệ vẫn được báo như trước khi đổi lịch âm', () => {
    assert.match(describeCalendar({ mode: 'to_lunar', day: 20, month: 13 }, now), /Không có ngày/);
});
