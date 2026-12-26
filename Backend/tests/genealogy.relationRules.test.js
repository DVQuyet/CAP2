const test = require('node:test');
const assert = require('node:assert/strict');
const { buildKinshipGraph } = require('../src/modules/genealogy/core/kinshipGraph');
const { parseHistoricalDate } = require('../src/modules/genealogy/core/dates');
const { DEFAULT_POLICY } = require('../src/modules/genealogy/core/lineage');
const {
    issueKey, isHistoricalContext, validateGraph, diffIssues, classifyIssues, unionInterval, labelOf,
} = require('../src/modules/genealogy/core/relationRules');

const now = new Date('2026-02-17T05:00:00Z');

test('cùng cặp người đổi thứ tự hoặc trùng id chỉ báo lại nếu nặng hơn hoặc khác gia đình', () => {
    const old = { code: 'ANCESTOR_LOOP', personIds: [10, 2], familyId: 3, severity: 'warning' };
    const same = { ...old, personIds: ['2', 10, 2] };
    assert.equal(issueKey(same), issueKey(old));
    const worse = { ...same, severity: 'error' };
    const other = { ...same, familyId: 4 };
    assert.deepEqual(diffIssues([old], [same, worse, other]), [worse, other]);
    assert.deepEqual(diffIssues([worse], [old]), []);
});

test('quyền ghi nhạy cảm chỉ chuyển đúng vấn đề được phép sang xác nhận', () => {
    const legal = { severity: 'legal', historical: false };
    const sensitive = { ...legal, sensitiveAllowed: true };
    const historical = { ...legal, historical: true };
    const error = { severity: 'error' };
    assert.deepEqual(classifyIssues([sensitive]).blocking, [{ ...sensitive, strict: true }]);
    const result = classifyIssues([legal, sensitive, historical, error], { allowSensitive: true });
    assert.deepEqual(result.blocking, [{ ...legal, strict: true }, error]);
    assert.deepEqual(result.confirm, [{ ...sensitive, sensitive: true }, historical]);
    assert.equal(sensitive.sensitive, undefined);
});

test('nguồn giấy và mốc năm trong chính sách được xét độc lập khi có người còn sống', () => {
    const graph = buildKinshipGraph({
        people: [{ id: 1, is_living: 1 }, { id: 2, is_living: 0 }],
        families: [{ id: 10, father_id: 1, source_type: 'paper_genealogy' }],
    });
    const options = { personIds: [1, 2], now };
    const year = DEFAULT_POLICY.marriageLawYear;
    assert.equal(isHistoricalContext(graph, { ...options, eventDate: parseHistoricalDate(year) }), false);
    assert.equal(isHistoricalContext(graph, { ...options, eventDate: parseHistoricalDate(year - 1) }), true);
    assert.equal(isHistoricalContext(graph, { ...options, familyIds: [10] }), true);
    assert.equal(isHistoricalContext(graph, { personIds: [2], now }), true);
});

test('thời điểm kết thúc không rõ khác với hôn nhân đang tiếp diễn hoặc có ngày mất', () => {
    const graph = buildKinshipGraph({
        people: [{ id: 1, is_living: 1 }, { id: 2, death_date: '2025-07-04' }],
    });
    const family = { father_id: 1, mother_id: 2, relationship_status: 'active' };
    const interval = unionInterval(graph, family, now);
    assert.equal(interval.end, parseHistoricalDate('2025-07-04').end);
    assert.equal(interval.endKnown, true);
    const divorced = { ...family, relationship_status: 'divorced' };
    assert.equal(unionInterval(graph, divorced, now).endKnown, false);
    const ended = unionInterval(graph, { ...divorced, ended_at: '2024', ended_at_precision: 'year' }, now);
    assert.equal(ended.end, parseHistoricalDate('2024-12-31').end);
    assert.equal(ended.endKnown, true);
});

test('ngày mất trước ngày sinh chắc chắn thì chặn, ngày ước lượng chỉ yêu cầu xác nhận', () => {
    const person = { id: 1, surname: ' Đinh ', first_name: ' Hòa ', birth_date: '1990', death_date: '1900' };
    assert.equal(labelOf(person), 'Đinh Hòa');
    const graph = buildKinshipGraph({ people: [person, { ...person, id: 2, birth_date_precision: 'approximate' }] });
    const result = classifyIssues(validateGraph(graph, { now }));
    assert.deepEqual(result.blocking.map((i) => i.personIds), [[1]]);
    assert.deepEqual(result.confirm.map((i) => i.personIds), [[2]]);
    assert.ok([...result.blocking, ...result.confirm].every((issue) => issue.code === 'INVALID_LIFE_DATES'));
});

test('kiểm tra phạm vi phát hiện vòng qua con nuôi và bỏ lỗi tự làm cha ngoài nhánh', () => {
    const graph = buildKinshipGraph({
        people: [{ id: 1 }, { id: 2 }, { id: 3 }],
        families: [1, 2, 3].map((id) => ({ id, father_id: id })),
        children: [
            { family_id: 1, person_id: 2 }, { family_id: 2, person_id: 1, child_type: 'adopted' },
            { family_id: 3, person_id: 3 },
        ],
    });
    const scoped = validateGraph(graph, { now, scope: { personIds: ['1'] } });
    assert.ok(scoped.some((issue) => issue.code === 'ANCESTOR_LOOP' && issue.severity === 'error'));
    assert.ok(!scoped.some((issue) => issue.code === 'SELF_PARENT'));
    assert.ok(validateGraph(graph, { now }).some((issue) => issue.code === 'SELF_PARENT'));
});

test('chỉ xét một gia đình thì vẫn báo lỗi ngày tháng của vợ chồng và con trong gia đình đó', () => {
    const wrong = { birth_date: '1990', death_date: '1900' };
    const graph = buildKinshipGraph({
        people: [{ id: 1, ...wrong }, { id: 2 }, { id: 3, ...wrong }, { id: 4, ...wrong }],
        families: [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 4 }],
        children: [{ family_id: 10, person_id: 3 }],
    });
    const wrongIds = (scope) => validateGraph(graph, { now, scope })
        .filter((issue) => issue.code === 'INVALID_LIFE_DATES').flatMap((issue) => issue.personIds);
    assert.deepEqual(wrongIds({ familyIds: [10] }), [1, 3]);
    assert.deepEqual(wrongIds({ personIds: [4], familyIds: [10] }), [4], 'có personIds thì chỉ xét ngày tháng của những người đó');
    assert.deepEqual(wrongIds(null), [1, 3, 4]);
});

test('chỉ xét một gia đình thì bỏ lỗi ngày tháng của người ngoài gia đình', () => {
    const graph = buildKinshipGraph({
        people: [{ id: 1 }, { id: 2 }, { id: 3, birth_date: '1990', death_date: '1900' }],
        families: [{ id: 10, father_id: 1, mother_id: 2 }],
    });
    const issues = validateGraph(graph, { now, scope: { familyIds: [10] } });
    assert.deepEqual(issues.filter((issue) => issue.personIds.includes(3)), []);
});
