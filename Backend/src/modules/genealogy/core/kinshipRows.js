// Hằng số và chuẩn hóa các dòng people / families / children trước khi dựng đồ thị gia phả (kinshipGraph.js).
const MALE = 1;
const FEMALE = 2;

const CHILD_TYPES = ['biological', 'adopted', 'heir', 'step', 'foster', 'unknown'];
// Con ruột (và "không rõ" - mặc định coi như ruột) tạo quan hệ huyết thống.
const BLOOD_CHILD_TYPES = new Set(['biological', 'unknown']);
// Con nuôi, con thừa tự: quan hệ pháp lý/nghi lễ như cha mẹ - con.
const ADOPTIVE_CHILD_TYPES = new Set(['adopted', 'heir']);

// Con nuôi dưỡng: xưng hô như con nuôi (relationshipEngine, unions.js cũng vậy) nhưng không nối dòng, nên không nằm trong
// ADOPTIVE_CHILD_TYPES. Loại liên kết 'raised' của đồ thị gồm con ruột, con nuôi, con thừa tự và con nuôi dưỡng.
const FOSTER_CHILD_TYPE = 'foster';

const UNION_TYPES = ['marriage', 'concubine', 'cohabitation', 'unknown'];
const RELATIONSHIP_STATUSES = ['active', 'divorced', 'widowed', 'separated', 'annulled', 'unknown'];

const toId = (value) => {
    const id = Number(value);
    return Number.isFinite(id) && id > 0 ? id : null;
};

// Gia đình mới trong bản nháp có id tạm âm; chỉ loại bỏ id rỗng/0.
const toFamilyId = (value) => {
    if (value === null || value === undefined || value === '') return null;
    const id = Number(value);
    return Number.isFinite(id) && id !== 0 ? id : null;
};

const normalizeGender = (value) => {
    const gender = Number(value);
    return gender === MALE || gender === FEMALE ? gender : null;
};

const normalizeChildType = (value) => {
    const text = String(value || '').trim().toLowerCase();
    return CHILD_TYPES.includes(text) ? text : 'biological';
};

const normalizeUnionType = (value) => {
    const text = String(value || '').trim().toLowerCase();
    return UNION_TYPES.includes(text) ? text : 'marriage';
};

const normalizeRelationshipStatus = (value) => {
    const text = String(value || '').trim().toLowerCase();
    return RELATIONSHIP_STATUSES.includes(text) ? text : 'active';
};

const positiveIntOrNull = (value) => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? Math.round(number) : null;
};

const normalizePersonRow = (row) => ({
    ...row,
    id: toId(row.id),
    gender: normalizeGender(row.gender),
    generation: positiveIntOrNull(row.generation),
});

const normalizeFamilyRow = (row) => ({
    ...row,
    id: toFamilyId(row.id ?? row.family_id),
    father_id: toId(row.father_id),
    mother_id: toId(row.mother_id),
    relationship_status: normalizeRelationshipStatus(row.relationship_status),
    union_type: normalizeUnionType(row.union_type),
    wife_rank: positiveIntOrNull(row.wife_rank),
    husband_rank: positiveIntOrNull(row.husband_rank),
});

const normalizeChildRow = (row) => ({
    familyId: toFamilyId(row.family_id ?? row.familyId),
    personId: toId(row.person_id ?? row.personId),
    childType: normalizeChildType(row.child_type ?? row.childType),
    isPrimary: row.is_primary_lineage === undefined && row.isPrimary === undefined
        ? null
        : Number(row.is_primary_lineage ?? row.isPrimary) === 1 || row.isPrimary === true,
    sortOrder: Math.max(0, Math.round(Number(row.sort_order ?? row.sortOrder) || 0)),
});

// Hồ sơ thiếu giới tính nhưng đứng ở vai cha hoặc vai mẹ của gia đình: person.roleGender là giới tính theo vai đó, chỉ dùng
// để xưng hô (kinshipTerms.genderOf). Bỏ qua khi hai vai trái nhau hoặc vợ/chồng đã ghi cùng giới tính (nhập đảo vai).
// Thuộc tính không liệt kê được, nên không lẫn vào dữ liệu ghi lại và các phép kiểm tra giới tính.
const markRoleGenders = (people, families) => {
    const roles = new Map();
    const mark = (id, gender, spouseId) => {
        const person = people.get(id);
        if (!person || person.gender || people.get(spouseId)?.gender === gender) return;
        roles.set(person, roles.has(person) && roles.get(person) !== gender ? null : gender);
    };
    for (const family of families.values()) {
        mark(family.father_id, MALE, family.mother_id);
        mark(family.mother_id, FEMALE, family.father_id);
    }
    roles.forEach((value, person) => { if (value) Object.defineProperty(person, 'roleGender', { value }); });
};

const isBloodLink = (link) => BLOOD_CHILD_TYPES.has(link.childType);
const isAdoptiveLink = (link) => ADOPTIVE_CHILD_TYPES.has(link.childType);
const isFosterLink = (link) => link.childType === FOSTER_CHILD_TYPE;

const LINK_KINDS = {
    blood: isBloodLink,
    adoptive: isAdoptiveLink,
    kin: (link) => isBloodLink(link) || isAdoptiveLink(link),
    raised: (link) => isBloodLink(link) || isAdoptiveLink(link) || isFosterLink(link),
};
// Liên kết có thuộc nhóm `kind` không; kind lạ ('any') nhận mọi liên kết.
const linkIsOfKind = (link, kind) => (LINK_KINDS[kind] ? LINK_KINDS[kind](link) : true);

module.exports = {
    MALE,
    FEMALE,
    CHILD_TYPES,
    UNION_TYPES,
    RELATIONSHIP_STATUSES,
    BLOOD_CHILD_TYPES,
    ADOPTIVE_CHILD_TYPES,
    toId,
    toFamilyId,
    normalizeGender,
    normalizeChildType,
    normalizeUnionType,
    normalizeRelationshipStatus,
    normalizePersonRow,
    normalizeFamilyRow,
    normalizeChildRow,
    markRoleGenders,
    isBloodLink,
    isAdoptiveLink,
    isFosterLink,
    linkIsOfKind,
};
