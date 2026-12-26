// Khóa hành vi hiện tại của core/relationIssues.js (hàm thuần): khóa vấn đề, bối cảnh lịch sử, gom, so trước/sau, phân loại.
const test = require('node:test');
const assert = require('node:assert/strict');
const issues = require('../src/modules/genealogy/core/relationIssues');
const { DEFAULT_POLICY } = require('../src/modules/genealogy/core/lineage');

const NOW = new Date(2026, 11, 26);
const dayOfYear = (year) => Math.floor(Date.UTC(year, 0, 1) / 86400000);

function graphOf(people = [], families = []) {
    const byId = (rows) => new Map(rows.map((row) => [Number(row.id), row]));
    const p = byId(people), f = byId(families);
    return { person: (id) => p.get(Number(id)) || null, family: (id) => f.get(Number(id)) || null };
}

const living = { id: 1, display_name: 'Nguyễn Văn A', is_living: 1, birth_date: '1980-01-01' };
const dead = { id: 2, display_name: 'Trần Thị B', is_living: 0 };
const unknown = { id: 3, display_name: 'Lê Văn C', is_living: null };
const paper = { id: 4, display_name: 'Phạm Văn D', is_living: 1, birth_date: '1990-01-01', source_type: 'Paper_Genealogy' };

test('labelOf: ưu tiên tên hiển thị, rồi ghép họ - đệm - tên, cuối cùng là mã; không có người thì "Thành viên"', () => {
    assert.equal(issues.labelOf({ id: 5, display_name: '  Nguyễn Văn A  ', surname: 'Trần' }), 'Nguyễn Văn A');
    assert.equal(issues.labelOf({ id: 5, surname: ' Nguyễn ', middle_name: '', first_name: 'An' }), 'Nguyễn An');
    assert.equal(issues.labelOf({ id: 5, display_name: '   ' }), 'Thành viên #5');
    assert.equal(issues.labelOf(null), 'Thành viên');
    assert.equal(issues.labelOf(undefined), 'Thành viên');
});

test('issueKey: mã + id người đã bỏ trùng và xếp tăng dần + mã gia đình; thiếu phần nào thì để trống', () => {
    assert.equal(issues.issueKey({ code: 'X', personIds: [9, '2', 9], familyId: 4 }), 'X:2,9:4');
    assert.equal(issues.issueKey({ code: 'X', personIds: [2, 9] }), 'X:2,9:');
    assert.equal(issues.issueKey({ code: 'X' }), 'X::');
    assert.equal(issues.issueKey({ code: 'X', personIds: [], familyId: 0 }), 'X::');
});

test('dateSeverity: có một ngày ước lượng thì chỉ là cảnh báo, còn lại là lỗi', () => {
    assert.equal(issues.dateSeverity({ uncertain: false }, { uncertain: false }), 'error');
    assert.equal(issues.dateSeverity({ uncertain: false }, { uncertain: true }), 'warning');
    assert.equal(issues.dateSeverity(null, undefined), 'error');
    assert.equal(issues.dateSeverity(), 'error');
});

test('isHistoricalContext: nguồn gia phả giấy (không phân biệt hoa thường) ở người hoặc gia đình là bối cảnh lịch sử', () => {
    const graph = graphOf([living, paper], [{ id: 10, source_type: 'paper_genealogy' }, { id: 11, source_type: 'manual' }]);
    assert.equal(issues.isHistoricalContext(graph, { personIds: [1, 4], now: NOW }), true);
    assert.equal(issues.isHistoricalContext(graph, { personIds: [1], familyIds: [10], now: NOW }), true);
    assert.equal(issues.isHistoricalContext(graph, { personIds: [1], familyIds: [11], now: NOW }), false);
});

test('isHistoricalContext: mọi người liên quan đã mất hoặc chưa rõ là lịch sử; còn một người sống thì không', () => {
    const graph = graphOf([living, dead, unknown]);
    assert.equal(issues.isHistoricalContext(graph, { personIds: [2, 3], now: NOW }), true);
    assert.equal(issues.isHistoricalContext(graph, { personIds: [1, 2], now: NOW }), false);
    // Không tìm thấy ai (id lạ, mảng rỗng) thì không coi là lịch sử.
    assert.equal(issues.isHistoricalContext(graph, { personIds: [99], now: NOW }), false);
    assert.equal(issues.isHistoricalContext(graph, { now: NOW }), false);
});

test('isHistoricalContext: sự việc kết thúc trước năm mốc luật hôn nhân là lịch sử, đúng ngày đầu năm mốc thì không', () => {
    const graph = graphOf([living]);
    const lawDay = dayOfYear(DEFAULT_POLICY.marriageLawYear);
    assert.equal(issues.isHistoricalContext(graph, { personIds: [1], eventDate: { end: lawDay - 1 }, now: NOW }), true);
    assert.equal(issues.isHistoricalContext(graph, { personIds: [1], eventDate: { end: lawDay }, now: NOW }), false);
    const later = { ...DEFAULT_POLICY, marriageLawYear: DEFAULT_POLICY.marriageLawYear + 50 };
    assert.equal(issues.isHistoricalContext(graph, { personIds: [1], eventDate: { end: lawDay }, policy: later, now: NOW }), true);
});

test('IssueCollector.add: chuẩn hóa id, bỏ eventDate, chỉ vấn đề "legal" mới được gắn cờ historical', () => {
    const collector = new issues.IssueCollector(graphOf([living, dead, unknown]), DEFAULT_POLICY, NOW);
    collector.add({ code: 'A', severity: 'legal', personIds: ['2', 3, 3, 0], familyId: '7', eventDate: { end: 1 } });
    collector.add({ code: 'B', severity: 'legal', personIds: [1, 2] });
    collector.add({ code: 'C', severity: 'error', personIds: [2] });
    const [a, b, c] = collector.list();
    assert.deepEqual(a, { code: 'A', severity: 'legal', personIds: [2, 3], familyId: 7, historical: true });
    assert.deepEqual(b, { code: 'B', severity: 'legal', personIds: [1, 2], familyId: null, historical: false });
    assert.deepEqual(c, { code: 'C', severity: 'error', personIds: [2], familyId: null });
});

test('IssueCollector: cùng khóa thì giữ bản nặng hơn; bản nhẹ hơn hoặc ngang mức đến sau bị bỏ', () => {
    const collector = new issues.IssueCollector(graphOf([living]), DEFAULT_POLICY, NOW);
    collector.add({ code: 'A', severity: 'warning', personIds: [1, 5], message: 'đầu' });
    collector.add({ code: 'A', severity: 'warning', personIds: [5, 1], message: 'ngang mức' });
    assert.equal(collector.list()[0].message, 'đầu');
    collector.add({ code: 'A', severity: 'error', personIds: [5, 1], message: 'nặng hơn' });
    collector.add({ code: 'A', severity: 'notice', personIds: [1, 5], message: 'nhẹ hơn' });
    assert.equal(collector.list().length, 1);
    assert.equal(collector.list()[0].message, 'nặng hơn');
    assert.deepEqual(new issues.IssueCollector(graphOf(), DEFAULT_POLICY, NOW).list(), []);
});

test('SEVERITY_RANK: error > legal > warning > notice', () => {
    assert.deepEqual(issues.SEVERITY_RANK, { error: 4, legal: 3, warning: 2, notice: 1 });
});

test('diffIssues: chỉ trả vấn đề mới hoặc nặng lên; vấn đề có sẵn, nhẹ đi hay đã hết thì bỏ qua', () => {
    const before = [
        { code: 'A', severity: 'warning', personIds: [1, 2] },
        { code: 'B', severity: 'error', personIds: [3] },
        { code: 'D', severity: 'error', personIds: [4] },
    ];
    const after = [
        { code: 'A', severity: 'error', personIds: [2, 1] },
        { code: 'B', severity: 'warning', personIds: [3] },
        { code: 'C', severity: 'notice', personIds: [3] },
        { code: 'D', severity: 'error', personIds: [4] },
    ];
    assert.deepEqual(issues.diffIssues(before, after).map((issue) => issue.code), ['A', 'C']);
    assert.deepEqual(issues.diffIssues(undefined, after).length, 4);
    assert.deepEqual(issues.diffIssues(before), []);
    // Khác mã gia đình là vấn đề khác.
    assert.equal(issues.diffIssues([{ code: 'A', severity: 'error', familyId: 1 }], [{ code: 'A', severity: 'error', familyId: 2 }]).length, 1);
});

test('classifyIssues: lỗi thì chặn, cảnh báo cần xác nhận, notice chỉ thông báo', () => {
    const result = issues.classifyIssues([
        { code: 'E', severity: 'error' }, { code: 'W', severity: 'warning' }, { code: 'N', severity: 'notice' },
    ]);
    assert.deepEqual(result.blocking.map((issue) => issue.code), ['E']);
    assert.deepEqual(result.confirm.map((issue) => issue.code), ['W']);
    assert.deepEqual(result.notices.map((issue) => issue.code), ['N']);
    assert.deepEqual(issues.classifyIssues(), { blocking: [], confirm: [], notices: [] });
});

test('classifyIssues với "legal": lịch sử thì xác nhận; nhạy cảm chỉ qua khi người gọi có quyền; còn lại chặn kèm strict', () => {
    const historical = { code: 'H', severity: 'legal', historical: true };
    const sensitive = { code: 'S', severity: 'legal', historical: false, sensitiveAllowed: true };
    const plain = { code: 'P', severity: 'legal', historical: false };
    const member = issues.classifyIssues([historical, sensitive, plain]);
    assert.deepEqual(member.confirm, [historical]);
    assert.deepEqual(member.blocking, [{ ...sensitive, strict: true }, { ...plain, strict: true }]);
    const manager = issues.classifyIssues([historical, sensitive, plain], { allowSensitive: true });
    assert.deepEqual(manager.confirm, [historical, { ...sensitive, sensitive: true }]);
    assert.deepEqual(manager.blocking, [{ ...plain, strict: true }]);
    // Mức lạ (không thuộc bốn mức) rơi vào nhóm thông báo.
    assert.deepEqual(issues.classifyIssues([{ code: 'Z', severity: 'khac' }]).notices.length, 1);
});
