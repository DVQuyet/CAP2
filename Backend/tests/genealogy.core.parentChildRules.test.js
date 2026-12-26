// Khóa hành vi hiện tại của core/parentChildRules.js: kiểm ngày sinh/mất của một người và từng liên kết cha mẹ - con.
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildKinshipGraph } = require('../src/modules/genealogy/core/kinshipGraph');
const { IssueCollector } = require('../src/modules/genealogy/core/relationIssues');
const { DEFAULT_POLICY } = require('../src/modules/genealogy/core/lineage');
const { checkPerson, checkChildLink } = require('../src/modules/genealogy/core/parentChildRules');

const NOW = new Date('2026-12-26T05:00:00Z');
const FATHER = { id: 1, display_name: 'Nguyễn Văn A', gender: 1, birth_date: '1950-03-04' };
const MOTHER = { id: 2, display_name: 'Trần Thị B', gender: 2, birth_date: '1955-06-07' };
const CHILD = { id: 3, display_name: 'Nguyễn Văn C', gender: 1, birth_date: '1980-01-02' };
const FAMILY = { id: 10, father_id: 1, mother_id: 2 };

// Dựng cây một gia đình rồi chạy checkChildLink cho mọi liên kết cha mẹ của người con; trả các vấn đề gom được.
function childIssues({ father = FATHER, mother = MOTHER, child = CHILD, family = FAMILY, childType = 'biological', extra = {} } = {}) {
    const graph = buildKinshipGraph({
        people: [father, mother, child, ...(extra.people || [])].filter(Boolean),
        families: [family, ...(extra.families || [])],
        children: [{ family_id: family.id, person_id: child.id, child_type: childType }, ...(extra.children || [])],
    });
    const collector = new IssueCollector(graph, DEFAULT_POLICY, NOW);
    for (const link of graph.parentLinks(child.id)) checkChildLink(collector, link);
    return collector.list();
}
const codes = (list) => list.map((issue) => issue.code).sort();

function personIssues(person) {
    const graph = buildKinshipGraph({ people: [person] });
    const collector = new IssueCollector(graph, DEFAULT_POLICY, NOW);
    checkPerson(collector, graph.person(person.id));
    return collector.list();
}

test('checkPerson: ngày sinh, ngày mất hợp lệ hoặc thiếu ngày thì không có vấn đề', () => {
    assert.deepEqual(personIssues({ id: 1, birth_date: '1950-03-04', death_date: '2001-05-06' }), []);
    assert.deepEqual(personIssues({ id: 1 }), []);
    assert.deepEqual(personIssues({ id: 1, death_date: '2001-05-06' }), []);
});

test('checkPerson: ngày sinh ở tương lai là lỗi chặn', () => {
    const [issue] = personIssues({ id: 1, display_name: 'Nguyễn Văn A', birth_date: '2027-01-01' });
    assert.equal(issue.code, 'BIRTH_DATE_IN_FUTURE');
    assert.equal(issue.severity, 'error');
    assert.deepEqual(issue.personIds, [1]);
    assert.match(issue.message, /Nguyễn Văn A/);
});

test('checkPerson: ngày mất trước ngày sinh là lỗi; hôm nay vẫn chưa phải tương lai', () => {
    const [issue] = personIssues({ id: 1, birth_date: '1950-03-04', death_date: '1949-12-31' });
    assert.equal(issue.code, 'INVALID_LIFE_DATES');
    assert.equal(issue.severity, 'error');
    assert.match(issue.message, /trước ngày sinh/);
    assert.deepEqual(personIssues({ id: 1, birth_date: '2026-12-26' }), []);
});

test('checkChildLink: gia đình bình thường không có vấn đề; thiếu ngày sinh thì bỏ qua các phép so ngày', () => {
    assert.deepEqual(childIssues(), []);
    assert.deepEqual(childIssues({ child: { id: 3, gender: 1 } }), []);
    assert.deepEqual(childIssues({ father: { id: 1, gender: 1 }, mother: { id: 2, gender: 2 } }), []);
});

test('checkChildLink: không tìm thấy người con hoặc gia đình thì không làm gì', () => {
    const graph = buildKinshipGraph({ people: [FATHER], families: [FAMILY] });
    const collector = new IssueCollector(graph, DEFAULT_POLICY, NOW);
    checkChildLink(collector, { personId: 99, familyId: 10, childType: 'biological' });
    checkChildLink(collector, { personId: 1, familyId: 99, childType: 'biological' });
    assert.deepEqual(collector.list(), []);
});

test('checkChildLink: một người là con trong chính gia đình mình làm cha/mẹ thì báo SELF_PARENT và dừng', () => {
    const list = childIssues({ child: FATHER, father: null });
    assert.deepEqual(codes(list), ['SELF_PARENT']);
    assert.equal(list[0].severity, 'error');
    assert.equal(list[0].familyId, 10);
});

test('checkChildLink: cha/mẹ đang là con cháu của người con thì báo vòng lặp tổ tiên', () => {
    // C là con của A-B, đồng thời A lại là con trong gia đình do C làm cha.
    const list = childIssues({
        extra: { families: [{ id: 11, father_id: 3 }], children: [{ family_id: 11, person_id: 1, child_type: 'biological' }] },
    });
    assert.ok(codes(list).includes('ANCESTOR_LOOP'));
    const loop = list.find((issue) => issue.code === 'ANCESTOR_LOOP');
    assert.equal(loop.severity, 'error');
    assert.deepEqual(loop.personIds, [3, 1]);
});

test('checkChildLink: hai cặp cha mẹ ruột là lỗi; cặp thứ hai là cha mẹ nuôi thì được', () => {
    const second = { people: [{ id: 4, display_name: 'Lê Văn D', gender: 1, birth_date: '1951-01-01' }], families: [{ id: 12, father_id: 4 }] };
    const twoBlood = childIssues({ extra: { ...second, children: [{ family_id: 12, person_id: 3, child_type: 'biological' }] } });
    assert.deepEqual(codes(twoBlood), ['MULTIPLE_BIOLOGICAL_PARENTS']);
    assert.deepEqual(twoBlood[0].personIds, [3]);
    const adopted = childIssues({ extra: { ...second, children: [{ family_id: 12, person_id: 3, child_type: 'adopted' }] } });
    assert.deepEqual(codes(adopted), []);
});

test('checkChildLink: cha/mẹ ruột trùng ngày sinh với con là lỗi; sinh sau con là lỗi PARENT_BORN_AFTER_CHILD', () => {
    const same = childIssues({ father: { ...FATHER, birth_date: '1980-01-02' } });
    assert.deepEqual(codes(same), ['PARENT_CHILD_SAME_BIRTH_DATE']);
    const after = childIssues({ mother: { ...MOTHER, birth_date: '1990-01-01' } });
    assert.deepEqual(codes(after), ['PARENT_BORN_AFTER_CHILD']);
    assert.equal(after[0].severity, 'error');
    assert.match(after[0].message, /trước mẹ Trần Thị B/);
});

test('checkChildLink: cha mẹ dưới 12 tuổi là lỗi, dưới 16 tuổi là cảnh báo', () => {
    const tooYoung = childIssues({ father: { ...FATHER, birth_date: '1970-01-01' } });
    assert.deepEqual(codes(tooYoung), ['PARENT_TOO_YOUNG']);
    assert.equal(tooYoung[0].severity, 'error');
    const underAge = childIssues({ mother: { ...MOTHER, birth_date: '1965-01-01' } });
    assert.deepEqual(codes(underAge), ['PARENT_UNDER_AGE']);
    assert.equal(underAge[0].severity, 'warning');
});

test('checkChildLink: mẹ trên 55 tuổi, cha trên 80 tuổi lúc sinh con chỉ là cảnh báo', () => {
    const oldMother = childIssues({ mother: { ...MOTHER, birth_date: '1920-01-01' } });
    assert.deepEqual(codes(oldMother), ['MOTHER_TOO_OLD']);
    assert.equal(oldMother[0].severity, 'warning');
    const oldFather = childIssues({ father: { ...FATHER, birth_date: '1890-01-01' } });
    assert.deepEqual(codes(oldFather), ['FATHER_TOO_OLD']);
    // Cha 60 tuổi không bị nhắc: giới hạn tuổi mẹ không áp cho cha.
    assert.deepEqual(childIssues({ father: { ...FATHER, birth_date: '1920-01-01' } }), []);
});

test('checkChildLink: con sinh sau khi mẹ mất là lỗi; sau khi cha mất trong 300 ngày thì được, quá 300 ngày là lỗi', () => {
    const afterMother = childIssues({ mother: { ...MOTHER, death_date: '1979-12-01' } });
    assert.deepEqual(codes(afterMother), ['BORN_AFTER_MOTHER_DEATH']);
    assert.equal(afterMother[0].severity, 'error');
    assert.deepEqual(childIssues({ father: { ...FATHER, death_date: '1979-06-01' } }), []);
    const longAfter = childIssues({ father: { ...FATHER, death_date: '1978-01-01' } });
    assert.deepEqual(codes(longAfter), ['BORN_LONG_AFTER_FATHER_DEATH']);
});

test('checkChildLink với con nuôi: không xét tuổi sinh con, chỉ cảnh báo khi cha/mẹ nuôi sinh sau con', () => {
    assert.deepEqual(childIssues({ childType: 'adopted', father: { ...FATHER, birth_date: '1975-01-01' } }), []);
    const younger = childIssues({ childType: 'adopted', mother: { ...MOTHER, birth_date: '1990-01-01' } });
    assert.deepEqual(codes(younger), ['ADOPTIVE_PARENT_YOUNGER']);
    assert.equal(younger[0].severity, 'warning');
    assert.match(younger[0].message, /^Mẹ nuôi Trần Thị B/);
});
