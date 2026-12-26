const { can } = require('../../config/permissions');
// Ẩn quan hệ nhạy cảm (families.visibility = 'managers') khỏi cây mà thành viên thường xem.
// Con của quan hệ đó vẫn hiển thị là con của người còn lại; người vợ/chồng chỉ có quan hệ ẩn thì bị ẩn theo.
const canSeeSensitiveRelations = (user) => can(user, 'tree.viewSensitive');

// Gia đình bị ẩn trả về như một gia đình một cha/mẹ bình thường: loại quan hệ, thứ bậc vợ/chồng, tình trạng, ngày và
// chính cờ visibility đều cho biết có một cuộc hôn nhân đang được giấu.
const NEUTRAL_FAMILY = Object.freeze({
    marriage_date: null, marriage_date_precision: 'exact', relationship_status: 'active',
    ended_at: null, ended_at_precision: 'exact', union_type: 'marriage', wife_rank: null, husband_rank: null,
    relation_note: null, source_type: null, source_note: null, visibility: 'public',
});

// Ẩn một cuộc hôn nhân thì thứ bậc của những người còn lại bị hụt số ("vợ hai" mà không có vợ cả) và chỉ ra người đang bị giấu.
// Đánh số lại liên tục theo thứ tự cũ; chỉ còn một người thì bỏ số. Người không có quan hệ ẩn thì giữ nguyên.
const renumberRanks = (families, hidden, personKey, spouseKey, rankKey) => {
    const affected = new Set(hidden.map((family) => Number(family[personKey])).filter(Boolean));
    const byPerson = new Map();
    families.forEach((family) => {
        const id = Number(family[personKey]);
        if (!affected.has(id) || !family[spouseKey]) return;
        byPerson.set(id, [...(byPerson.get(id) || []), family]);
    });
    const ranks = new Map();
    for (const unions of byPerson.values()) {
        const used = [...new Set(unions.map((family) => Number(family[rankKey])).filter(Boolean))].sort((a, b) => a - b);
        unions.filter((family) => family[rankKey]).forEach((family) => {
            ranks.set(family, unions.length > 1 ? used.indexOf(Number(family[rankKey])) + 1 : null);
        });
    }
    return families.map((family) => (ranks.has(family) ? { ...family, [rankKey]: ranks.get(family) } : family));
};

const applyFamilyVisibility = ({ people = [], families = [], children = [] }, user) => {
    if (canSeeSensitiveRelations(user)) return { people, families, children };
    const hidden = families.filter((family) => String(family.visibility || 'public') === 'managers');
    if (!hidden.length) return { people, families, children };

    const unionCount = new Map();
    families.forEach((family) => {
        [family.father_id, family.mother_id].filter(Boolean).forEach((id) => {
            unionCount.set(Number(id), (unionCount.get(Number(id)) || 0) + 1);
        });
    });

    const hiddenSpouseIds = new Set();
    const hiddenIds = new Set(hidden.map((family) => Number(family.id)));
    const nextFamilies = families.map((family) => {
        if (!hiddenIds.has(Number(family.id))) return family;
        const fatherUnions = unionCount.get(Number(family.father_id)) || 0;
        const motherUnions = unionCount.get(Number(family.mother_id)) || 0;
        const hideMother = fatherUnions >= motherUnions;
        const hiddenSpouse = hideMother ? family.mother_id : family.father_id;
        if (hiddenSpouse) hiddenSpouseIds.add(Number(hiddenSpouse));
        return {
            ...family,
            father_id: hideMother ? family.father_id : null,
            mother_id: hideMother ? null : family.mother_id,
            ...NEUTRAL_FAMILY,
        };
    });

    const stillReferenced = new Set();
    nextFamilies.forEach((family) => {
        [family.father_id, family.mother_id].filter(Boolean).forEach((id) => stillReferenced.add(Number(id)));
    });
    children.forEach((row) => stillReferenced.add(Number(row.person_id)));
    const removedPeople = new Set([...hiddenSpouseIds].filter((id) => !stillReferenced.has(id)));

    const ranked = renumberRanks(
        renumberRanks(nextFamilies, hidden, 'father_id', 'mother_id', 'wife_rank'),
        hidden, 'mother_id', 'father_id', 'husband_rank'
    );

    return {
        people: people.filter((person) => !removedPeople.has(Number(person.id))),
        families: ranked.filter((family) => family.father_id || family.mother_id),
        children,
    };
};

module.exports = {
    canSeeSensitiveRelations,
    applyFamilyVisibility,
};
