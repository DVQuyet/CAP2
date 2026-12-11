// Lên kế hoạch sự kiện (plan_event): parser intents/planEvent.js, hàm thuần eventPlanTimeline.js và eventPlanFamily.js.
// "Hôm nay" truyền vào (now) nên kết quả không phụ thuộc ngày chạy.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parsePlanEvent } = require('../src/modules/chatbot/intents/planEvent');
const intentParser = require('../src/modules/chatbot/intentParserService');
const plan = require('../src/modules/chatbot/eventPlanTimeline');
const { familyCircle } = require('../src/modules/chatbot/eventPlanFamily');
const calendar = require('../src/modules/calendar/calendar.controller');

const NOW = new Date(2026, 9, 15, 9, 0, 0); // 15/10/2026

test('parser: giỗ một người, có dấu và không dấu', () => {
    assert.deepEqual(parsePlanEvent('Lên kế hoạch giỗ ông nội').entities, { kind: 'death_anniversary', who: 'ông nội', label: 'giỗ' });
    assert.equal(parsePlanEvent('len ke hoach gio ong noi').entities.who, 'ong noi');
    assert.equal(parsePlanEvent('Chuẩn bị giỗ Trần Văn Hưng').entities.who, 'Trần Văn Hưng', 'giữ nguyên dấu của tên');
    assert.equal(parsePlanEvent('Giúp tôi lập kế hoạch giỗ đầu của bà nội năm nay').entities.who, 'bà nội', 'bỏ "đầu", "của", "năm nay"');
    assert.equal(parsePlanEvent('chuan bi gio ba toi').entities.who, 'ba toi', '"toi" không bị cắt như "tới"');
    assert.equal(parsePlanEvent('Lên kế hoạch giỗ').entities.who, null);
});

test('parser: sự kiện của họ, nhãn luôn có dấu', () => {
    assert.deepEqual(parsePlanEvent('Lập kế hoạch họp họ cuối năm').entities, { kind: 'clan_meeting', who: null, label: 'họp họ' });
    assert.equal(parsePlanEvent('lap ke hoach hop ho cuoi nam').entities.label, 'họp họ');
    assert.equal(parsePlanEvent('Lên kế hoạch đi tảo mộ').entities.kind, 'grave_visit');
    assert.equal(parsePlanEvent('Lên kế hoạch giỗ tổ').entities.kind, 'clan_anniversary');
    assert.equal(parsePlanEvent('Lên kế hoạch giỗ ông tổ').entities.kind, 'clan_anniversary', 'giỗ ông tổ = giỗ tổ');
    assert.equal(parsePlanEvent('Chuẩn bị giỗ cụ tổ').entities.kind, 'clan_anniversary');
    assert.equal(parsePlanEvent('Kế hoạch mừng thọ bà nội ngày 20/12').entities.who, 'bà nội');
});

test('parser: không nhận câu hỏi phong tục, câu tra ngày, câu không phải sự kiện', () => {
    assert.equal(parsePlanEvent('Chuẩn bị giỗ cần những gì?'), null);
    assert.equal(parsePlanEvent('Giỗ ông nội là ngày nào?'), null);
    assert.equal(parsePlanEvent('Kế hoạch quỹ họ năm nay'), null);
});

test('intentParserService: plan_event ở cả hai chế độ cờ CHATBOT_ACCENT_FIRST', () => {
    const saved = process.env.CHATBOT_ACCENT_FIRST;
    try {
        for (const flag of ['0', '1']) {
            process.env.CHATBOT_ACCENT_FIRST = flag;
            assert.equal(intentParser.parse('Lên kế hoạch giỗ ông nội').intent, 'plan_event');
            assert.equal(intentParser.parse('Lập kế hoạch họp họ cuối năm').intent, 'plan_event');
            assert.equal(intentParser.parse('Ngày giỗ của ông nội tôi là ngày nào?').intent, 'person_anniversary');
        }
    } finally {
        process.env.CHATBOT_ACCENT_FIRST = saved || '';
    }
});

test('mốc việc lùi từ ngày tổ chức; mốc đã qua gộp thành "Làm ngay"', () => {
    const far = plan.buildTimeline({ kind: 'death_anniversary', eventIso: '2026-11-21', now: NOW });
    assert.deepEqual(far.map((item) => [item.daysBefore, item.dateIso, item.passed]), [
        [30, '2026-10-22', false], [14, '2026-11-07', false], [7, '2026-11-14', false], [1, '2026-11-20', false], [0, '2026-11-21', false],
    ]);
    const near = plan.buildTimeline({ kind: 'clan_meeting', eventIso: '2026-10-25', now: NOW });
    assert.deepEqual(near.filter((item) => item.passed).map((item) => item.daysBefore), [30, 14]);
    const lines = plan.timelineLines(near);
    assert.match(lines[0], /^- Làm ngay \(các mốc trước 14 ngày đã qua\)/);
    assert.match(lines[1], /^- Trước 7 ngày \(18\/10\/2026\):/);
    assert.equal(lines.length, 4);

    const undated = plan.timelineLines(plan.buildTimeline({ kind: 'grave_visit', now: NOW }));
    assert.match(undated[0], /^- Trước 30 ngày: /);
    assert.match(undated[4], /^- Đúng ngày: /);
});

test('giỗ đầu, giỗ hết, giỗ thường; ước lượng mâm', () => {
    assert.equal(plan.anniversaryStage({ deathLunarYear: 2025, eventLunarYear: 2026 }).stage, 'first');
    assert.equal(plan.anniversaryStage({ deathLunarYear: 2024, eventLunarYear: 2026 }).stage, 'second');
    assert.deepEqual(plan.anniversaryStage({ deathLunarYear: 2001, eventLunarYear: 2027 }), { count: 26, stage: 'regular' });
    assert.equal(plan.anniversaryStage({ deathYear: 2024, eventYear: 2026 }), null, 'chỉ biết năm mất, gần: không kết luận');
    assert.equal(plan.anniversaryStage({ deathYear: 1950, eventYear: 2026 }).stage, 'regular');
    assert.equal(plan.anniversaryStage({}), null);
    assert.equal(plan.estimateTrays(13), 3);
    assert.equal(plan.estimateTrays(0), 0);
});

test('họp họ cuối năm: hai chủ nhật trước 23 tháng Chạp', () => {
    const picks = plan.suggestYearEndDates({
        now: NOW,
        lunarToSolar: (day, month, year) => calendar.convertLunar2SolarDate(day, month, year, 0, 7),
        solarToLunar: calendar.solarIsoToLunar,
    });
    assert.equal(picks.limitIso, '2027-01-30');
    assert.deepEqual(picks.dates, ['2027-01-17', '2027-01-24']);
    picks.dates.forEach((iso) => assert.equal(plan.weekdayOf(iso), 'Chủ nhật'));
});

test('con cháu, dâu rể và người chủ trì trên đồ thị', () => {
    const person = (id, gender, extra = {}) => ({ id, gender, is_living: 1, display_name: `Người ${id}`, ...extra });
    const people = new Map([
        [1, person(1, 1, { is_living: 0 })],
        [2, person(2, 1, { is_living: 0, birth_date: '1950-01-01' })],
        [3, person(3, 1, { birth_date: '1955-01-01' })],
        [4, person(4, 2)],
        [5, person(5, 1, { birth_date: '1975-01-01' })],
        [6, person(6, 2)],
    ]);
    const edge = (to, type, childType = 'biological') => ({ to, type, childType });
    const adjacency = new Map([
        [1, [edge(2, 'son'), edge(3, 'son')]],
        [2, [edge(5, 'son'), edge(4, 'spouse')]],
        [5, [edge(6, 'spouse')]],
    ]);
    const circle = familyCircle({ people, adjacency }, people.get(1));
    assert.equal(circle.descendants, 3);
    assert.deepEqual(circle.byDepth, [['con', 2], ['cháu', 1]]);
    assert.equal(circle.livingDescendants, 2);
    assert.equal(circle.guests, 3, 'con cháu còn sống + dâu của người còn sống');
    assert.deepEqual(circle.host, { kind: 'grandson', id: 5, name: 'Người 5', fatherName: 'Người 2' });

    people.get(3).birth_date = null;
    assert.equal(familyCircle({ people, adjacency }, people.get(1)).host, null, 'không xếp được con trai trưởng: không nêu tên');
});
