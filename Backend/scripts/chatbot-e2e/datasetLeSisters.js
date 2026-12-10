// Biến thể họ Lê để đo "chị hai" theo vùng: người hỏi là Lê Thị Na (id 14, con của Lê Văn Út), có hai chị ruột.
// Chị em ruột của Na theo năm sinh: 1 Lan 1989, 2 Liên 1992, 3 Na 1995. Miền Nam "chị hai" = con thứ 1 (Lan),
// miền Bắc = con thứ 2 (Liên). Chỉ thêm người ở bản sao này; dữ liệu họ Lê gốc (anh hai/anh ba của Tâm) giữ nguyên.
const NA = 14;
const UT_FAMILY = 6;

function sisterOf(base, id, displayName, birthDate) {
    const parts = displayName.split(' ');
    return {
        ...base, id, display_name: displayName, surname: parts[0], middle_name: parts.slice(1, -1).join(' '),
        first_name: parts[parts.length - 1], birth_date: birthDate,
    };
}

module.exports = function buildLeSisters(le, clanId) {
    const na = le.people.find((row) => row.id === NA);
    const template = le.children.find((row) => row.person_id === NA);
    if (!na || template?.family_id !== UT_FAMILY) throw new Error('datasetLeSisters: Na không còn là con của Lê Văn Út');
    const people = [...le.people, sisterOf(na, 19, 'Lê Thị Lan', '1989-03-08'), sisterOf(na, 20, 'Lê Thị Liên', '1992-05-20')]
        .map((row) => ({ ...row, clan_id: clanId }));
    const children = [
        ...le.children.map((row) => (row.person_id === NA ? { ...row, sort_order: 3 } : row)),
        { ...template, id: 9001, person_id: 19, sort_order: 1 },
        { ...template, id: 9002, person_id: 20, sort_order: 2 },
    ];
    return {
        ...le,
        clanId,
        me: NA,
        people,
        families: le.families.map((row) => ({ ...row, clan_id: clanId })),
        children,
        clan: { ...le.clan, id: clanId },
    };
};
