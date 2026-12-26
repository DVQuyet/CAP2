// Khóa hành vi hiện tại của core/marriageRules.js: kiểm một gia đình (vợ chồng), khoảng thời gian hôn nhân, lệch đời.
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildKinshipGraph } = require('../src/modules/genealogy/core/kinshipGraph');
const { IssueCollector } = require('../src/modules/genealogy/core/relationIssues');
const { DEFAULT_POLICY } = require('../src/modules/genealogy/core/lineage');
const { parseHistoricalDate } = require('../src/modules/genealogy/core/dates');
const { checkFamily, checkSpouseGenerations, unionInterval } = require('../src/modules/genealogy/core/marriageRules');

const NOW = new Date('2026-12-26T05:00:00Z');
const man = (id, name, extra = {}) => ({ id, display_name: name, gender: 1, is_living: 1, birth_date: '1950-03-04', ...extra });
const woman = (id, name, extra = {}) => ({ id, display_name: name, gender: 2, is_living: 1, birth_date: '1955-06-07', ...extra });
const A = man(1, 'Nguyễn Văn A');
const B = woman(2, 'Trần Thị B');
const link = (family_id, person_id, child_type = 'biological') => ({ family_id, person_id, child_type });

// Chạy checkFamily cho một gia đình trong cây; trả danh sách vấn đề.
function familyIssues(data, familyId = 10) {
    const graph = buildKinshipGraph({ people: [], families: [], children: [], ...data });
    const collector = new IssueCollector(graph, DEFAULT_POLICY, NOW);
    checkFamily(collector, graph.family(familyId));
    return collector.list();
}
const codes = (list) => list.map((issue) => issue.code).sort();
const only = (list, code) => list.find((issue) => issue.code === code);

test('checkFamily: vợ chồng bình thường, hoặc gia đình chỉ có một người, không có vấn đề', () => {
    assert.deepEqual(familyIssues({ people: [A, B], families: [{ id: 10, father_id: 1, mother_id: 2 }] }), []);
    assert.deepEqual(familyIssues({ people: [A], families: [{ id: 10, father_id: 1 }] }), []);
    assert.deepEqual(familyIssues({ people: [B], families: [{ id: 10, mother_id: 2 }] }), []);
});

test('checkFamily: cha và mẹ là cùng một người thì báo lỗi và dừng luôn', () => {
    const list = familyIssues({ people: [A], families: [{ id: 10, father_id: 1, mother_id: 1, marriage_date: '1900-01-01' }] });
    assert.deepEqual(codes(list), ['SAME_PERSON_AS_SPOUSE']);
    assert.equal(list[0].severity, 'error');
});

test('checkFamily: hai người cùng giới là lỗi; nữ ở vai chồng hoặc nam ở vai vợ là lỗi khi người kia chưa rõ giới', () => {
    const same = familyIssues({ people: [A, man(2, 'Lê Văn D')], families: [{ id: 10, father_id: 1, mother_id: 2 }] });
    assert.deepEqual(codes(same), ['SAME_GENDER_SPOUSE']);
    const noGender = { id: 2, display_name: 'Chưa rõ giới', is_living: 1 };
    const femaleHusband = familyIssues({ people: [woman(1, 'Trần Thị B'), noGender], families: [{ id: 10, father_id: 1, mother_id: 2 }] });
    assert.deepEqual(codes(femaleHusband), ['FEMALE_AS_HUSBAND']);
    const maleWife = familyIssues({ people: [{ ...noGender, id: 1 }, man(2, 'Lê Văn D')], families: [{ id: 10, father_id: 1, mother_id: 2 }] });
    assert.deepEqual(codes(maleWife), ['MALE_AS_WIFE']);
    // Đổi chỗ cả hai (nữ làm chồng, nam làm vợ): báo cả hai lỗi vai.
    const swapped = familyIssues({ people: [woman(1, 'Trần Thị B'), man(2, 'Nguyễn Văn A')], families: [{ id: 10, father_id: 1, mother_id: 2 }] });
    assert.deepEqual(codes(swapped), ['FEMALE_AS_HUSBAND', 'MALE_AS_WIFE']);
});

test('checkFamily: cặp vợ chồng đã có một gia đình khác (kể cả ghi đảo vai) là lỗi trùng gia đình', () => {
    const families = [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 1, mother_id: 2, relationship_status: 'divorced' }];
    assert.ok(codes(familyIssues({ people: [A, B], families })).includes('DUPLICATE_SPOUSE_FAMILY'));
    const reversed = [{ id: 10, father_id: 1, mother_id: 2 }, { id: 11, father_id: 2, mother_id: 1, relationship_status: 'divorced' }];
    assert.ok(codes(familyIssues({ people: [A, B], families: reversed })).includes('DUPLICATE_SPOUSE_FAMILY'));
});

test('checkFamily: ngày kết thúc trước ngày cưới, cưới trước khi sinh là lỗi; cưới sau khi mất chỉ là cảnh báo', () => {
    const ended = familyIssues({ people: [A, B], families: [{ id: 10, father_id: 1, mother_id: 2, marriage_date: '1980-01-01', ended_at: '1979-01-01', relationship_status: 'divorced' }] });
    assert.deepEqual(codes(ended), ['UNION_ENDED_BEFORE_START']);
    assert.equal(ended[0].severity, 'error');
    const early = familyIssues({ people: [A, B], families: [{ id: 10, father_id: 1, mother_id: 2, marriage_date: '1952-01-01' }] });
    assert.deepEqual(codes(early), ['MARRIAGE_BEFORE_BIRTH']);
    assert.deepEqual(early[0].personIds, [2]);
    const dead = man(1, 'Nguyễn Văn A', { is_living: 0, death_date: '1975-01-01' });
    const late = familyIssues({ people: [dead, B], families: [{ id: 10, father_id: 1, mother_id: 2, marriage_date: '1980-01-01' }] });
    assert.deepEqual(codes(late), ['MARRIAGE_AFTER_DEATH']);
    assert.equal(late[0].severity, 'warning');
    // Gia đình chỉ có một người vẫn được kiểm ngày cưới với ngày sinh của người đó.
    const single = familyIssues({ people: [A], families: [{ id: 10, father_id: 1, marriage_date: '1940-01-01' }] });
    assert.deepEqual(codes(single), ['MARRIAGE_BEFORE_BIRTH']);
});

test('checkFamily: cha lấy con ruột là trực hệ (legal); anh chị em ruột là "trong phạm vi ba đời"', () => {
    const daughter = woman(3, 'Nguyễn Thị C', { birth_date: '1980-01-01' });
    const direct = familyIssues({
        people: [A, B, daughter],
        families: [{ id: 9, father_id: 1, mother_id: 2 }, { id: 10, father_id: 1, mother_id: 3 }],
        children: [link(9, 3)],
    });
    assert.ok(codes(direct).includes('MARRIAGE_DIRECT_LINE'));
    assert.equal(only(direct, 'MARRIAGE_DIRECT_LINE').severity, 'legal');
    assert.equal(only(direct, 'MARRIAGE_DIRECT_LINE').historical, false);

    const son = man(4, 'Nguyễn Văn D', { birth_date: '1982-01-01' });
    const siblings = familyIssues({
        people: [A, B, daughter, son],
        families: [{ id: 9, father_id: 1, mother_id: 2 }, { id: 10, father_id: 4, mother_id: 3 }],
        children: [link(9, 3), link(9, 4)],
    });
    assert.deepEqual(codes(siblings), ['MARRIAGE_WITHIN_THREE_GENERATIONS']);
    assert.match(siblings[0].message, /anh chị em ruột/);
});

test('checkFamily: anh em họ (chung ông bà) vẫn trong ba đời; chung cụ (đời thứ tư) chỉ là ghi chú phong tục', () => {
    // Ông bà 1-2 có hai con 3, 4; mỗi người có một con (5 nam, 6 nữ); đời sau nữa là 7 nam, 8 nữ.
    const people = [A, B, man(3, 'Con Một', { birth_date: '1975-01-01' }), man(4, 'Con Hai', { birth_date: '1976-01-01' }),
        man(5, 'Cháu Một', { birth_date: '2000-01-01' }), woman(6, 'Cháu Hai', { birth_date: '2001-01-01' }),
        man(7, 'Chắt Một', { birth_date: '2024-01-01' }), woman(8, 'Chắt Hai', { birth_date: '2025-01-01' })];
    const base = [{ id: 1, father_id: 1, mother_id: 2 }, { id: 2, father_id: 3 }, { id: 3, father_id: 4 }, { id: 4, father_id: 5 }, { id: 5, mother_id: 6 }];
    const children = [link(1, 3), link(1, 4), link(2, 5), link(3, 6), link(4, 7), link(5, 8)];
    const cousins = familyIssues({ people, families: [...base, { id: 10, father_id: 5, mother_id: 6 }], children });
    assert.deepEqual(codes(cousins), ['MARRIAGE_WITHIN_THREE_GENERATIONS']);
    assert.match(cousins[0].message, /phạm vi ba đời/);
    const second = familyIssues({ people, families: [...base, { id: 10, father_id: 7, mother_id: 8 }], children });
    assert.deepEqual(codes(second), ['MARRIAGE_SAME_ANCESTOR']);
    assert.equal(second[0].severity, 'notice');
});

test('checkFamily: cha/mẹ nuôi lấy con nuôi bị báo MARRIAGE_ADOPTIVE_PARENT', () => {
    const adopted = woman(3, 'Lê Thị C', { birth_date: '1980-01-01' });
    const list = familyIssues({
        people: [A, adopted],
        families: [{ id: 9, father_id: 1 }, { id: 10, father_id: 1, mother_id: 3 }],
        children: [link(9, 3, 'adopted')],
    });
    assert.ok(codes(list).includes('MARRIAGE_ADOPTIVE_PARENT'));
    assert.equal(only(list, 'MARRIAGE_ADOPTIVE_PARENT').severity, 'legal');
});

test('checkFamily: cha chồng - con dâu và cha dượng - con riêng đều bị báo (legal)', () => {
    const son = man(3, 'Nguyễn Văn C', { birth_date: '1975-01-01' });
    const wifeOfSon = woman(4, 'Lê Thị D', { birth_date: '1976-01-01' });
    const inLaw = familyIssues({
        people: [A, son, wifeOfSon],
        families: [{ id: 8, father_id: 1 }, { id: 9, father_id: 3, mother_id: 4, relationship_status: 'divorced', ended_at: '2000-01-01' },
            { id: 10, father_id: 1, mother_id: 4, marriage_date: '2005-01-01' }],
        children: [link(8, 3)],
    });
    assert.ok(codes(inLaw).includes('MARRIAGE_PARENT_IN_LAW'));

    const stepDaughter = woman(5, 'Phạm Thị E', { birth_date: '1985-01-01' });
    const step = familyIssues({
        people: [A, B, stepDaughter],
        families: [{ id: 8, mother_id: 2 }, { id: 9, father_id: 1, mother_id: 2, relationship_status: 'divorced', ended_at: '2000-01-01' },
            { id: 10, father_id: 1, mother_id: 5, marriage_date: '2010-01-01' }],
        children: [link(8, 5)],
    });
    assert.ok(codes(step).includes('MARRIAGE_STEP_PARENT'));
    assert.equal(only(step, 'MARRIAGE_STEP_PARENT').severity, 'legal');
});

test('checkFamily: một người có hai cuộc hôn nhân cùng đang tiếp diễn là CONCURRENT_UNIONS; vợ trước đã mất trước lần cưới sau thì không', () => {
    const C = woman(3, 'Lê Thị C');
    const both = familyIssues({ people: [A, B, C], families: [{ id: 9, father_id: 1, mother_id: 2 }, { id: 10, father_id: 1, mother_id: 3 }] });
    assert.deepEqual(codes(both), ['CONCURRENT_UNIONS']);
    assert.deepEqual([both[0].severity, both[0].historical, both[0].sensitiveAllowed], ['legal', false, false]);
    assert.deepEqual(both[0].personIds, [1, 3, 2]);
    assert.match(both[0].message, /Nguyễn Văn A có nhiều vợ cùng thời điểm/);

    const concubine = familyIssues({ people: [A, B, C], families: [{ id: 9, father_id: 1, mother_id: 2 }, { id: 10, father_id: 1, mother_id: 3, union_type: 'concubine' }] });
    assert.equal(only(concubine, 'CONCURRENT_UNIONS').sensitiveAllowed, true);

    const widow = woman(2, 'Trần Thị B', { is_living: 0, death_date: '1990-01-01' });
    const remarried = familyIssues({ people: [A, widow, C], families: [{ id: 9, father_id: 1, mother_id: 2 }, { id: 10, father_id: 1, mother_id: 3, marriage_date: '1995-01-01' }] });
    assert.deepEqual(remarried, []);
});

test('unionInterval: có ngày cưới và ngày kết thúc thì lấy đúng hai mốc; chưa có ngày nào và cả hai còn sống thì vô hạn hai đầu', () => {
    const graph = buildKinshipGraph({ people: [A, B], families: [
        { id: 10, father_id: 1, mother_id: 2, marriage_date: '1980-01-01', ended_at: '1990-01-01', relationship_status: 'divorced' },
        { id: 11, father_id: 1, mother_id: 2 },
    ] });
    const dated = unionInterval(graph, graph.family(10), NOW);
    assert.equal(dated.start, parseHistoricalDate('1980-01-01').start);
    assert.equal(dated.end, parseHistoricalDate('1990-01-01').end);
    assert.equal(dated.endKnown, true);
    const open = unionInterval(graph, graph.family(11), NOW);
    assert.deepEqual([open.start, open.end, open.endKnown, open.marriage], [-Infinity, Infinity, true, null]);
});

test('unionInterval: một người mất có ngày thì kết thúc ở ngày mất; đã mất không rõ ngày hoặc đã ly hôn không ghi ngày thì endKnown = false', () => {
    const deadDated = woman(2, 'Trần Thị B', { is_living: 0, death_date: '1990-01-01' });
    const deadUndated = woman(3, 'Lê Thị C', { is_living: 0 });
    const graph = buildKinshipGraph({ people: [A, deadDated, deadUndated, woman(4, 'Phạm Thị D')], families: [
        { id: 10, father_id: 1, mother_id: 2 },
        { id: 11, father_id: 1, mother_id: 3 },
        { id: 12, father_id: 1, mother_id: 4, relationship_status: 'divorced' },
    ] });
    const byDeath = unionInterval(graph, graph.family(10), NOW);
    assert.deepEqual([byDeath.end, byDeath.endKnown], [parseHistoricalDate('1990-01-01').end, true]);
    const unknownDeath = unionInterval(graph, graph.family(11), NOW);
    assert.deepEqual([unknownDeath.end, unknownDeath.endKnown], [Infinity, false]);
    const divorced = unionInterval(graph, graph.family(12), NOW);
    assert.deepEqual([divorced.end, divorced.endKnown], [Infinity, false]);
});

test('checkSpouseGenerations: chỉ ghi chú khi cả hai đều có cha mẹ trên cây và số đời khác nhau', () => {
    const people = [A, B, man(3, 'Nguyễn Văn C'), woman(4, 'Lê Thị D'), man(5, 'Bố Vợ'), woman(6, 'Không Cha Mẹ')];
    const families = [{ id: 1, father_id: 1, mother_id: 2 }, { id: 2, father_id: 5 }, { id: 10, father_id: 3, mother_id: 4 }, { id: 11, father_id: 3, mother_id: 6 }, { id: 12, father_id: 3 }];
    const graph = buildKinshipGraph({ people, families, children: [link(1, 3), link(2, 4)] });
    const run = (familyId, generations) => {
        const collector = new IssueCollector(graph, DEFAULT_POLICY, NOW);
        checkSpouseGenerations(collector, graph.family(familyId), new Map(generations));
        return collector.list();
    };
    const differ = run(10, [[3, 2], [4, 3]]);
    assert.deepEqual(codes(differ), ['SPOUSE_DIFFERENT_GENERATION']);
    assert.equal(differ[0].severity, 'notice');
    assert.match(differ[0].message, /đời 2.*đời 3/);
    assert.deepEqual(run(10, [[3, 2], [4, 2]]), []);
    assert.deepEqual(run(10, [[3, 2]]), []);
    // Vợ không có cha mẹ trên cây, hoặc gia đình thiếu một người: không so đời.
    assert.deepEqual(run(11, [[3, 2], [6, 5]]), []);
    assert.deepEqual(run(12, [[3, 2]]), []);
});
