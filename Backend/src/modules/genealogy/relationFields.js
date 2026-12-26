const core = require('./core');

const SOURCE_TYPES = ['direct', 'paper_genealogy', 'oral', 'document', 'unknown'];
const PERSON_FIELDS_FOR_RULES = [
    'gender', 'generation', 'birth_date', 'birth_date_precision', 'death_date', 'death_date_precision',
    'is_living', 'source_type', 'display_name', 'surname', 'middle_name', 'first_name',
];

const pad = (value) => String(value).padStart(2, '0');

// mysql2 trả DATE thành Date theo giờ địa phương: lấy phần ngày theo giờ địa phương để không lệch múi giờ.
const toIsoDate = (value) => {
    if (value === undefined || value === null || value === '') return null;
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return null;
        return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
    }
    const text = String(value).trim();
    return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : null;
};

const normalizeSourceType = (value) => {
    const text = String(value || '').trim().toLowerCase();
    return SOURCE_TYPES.includes(text) ? text : null;
};

const normalizeRank = (value) => {
    if (value === undefined || value === null || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? Math.min(20, Math.round(number)) : null;
};

const normalizeOptionalText = (value) => {
    if (value === undefined || value === null) return null;
    const text = String(value).trim();
    return text || null;
};

function applyPersonFields(person, fields, explicitGenerations) {
    for (const key of PERSON_FIELDS_FOR_RULES) {
        if (!Object.prototype.hasOwnProperty.call(fields, key)) continue;
        let value = fields[key];
        if (key === 'birth_date' || key === 'death_date') value = toIsoDate(value);
        if (key === 'is_living') value = value === null || value === undefined || value === '' ? null : Number(value) ? 1 : 0;
        if (key === 'gender') value = core.normalizeGender(value);
        if (key === 'generation') {
            const generation = Number(value);
            const valid = Number.isFinite(generation) && generation > 0;
            // Chỉ coi là người dùng đổi đời khi khác giá trị đang lưu (form luôn gửi kèm đời hiện tại).
            if (valid && Math.round(generation) !== Number(person.generation)) {
                explicitGenerations.set(person.id, Math.round(generation));
            }
            value = valid ? Math.round(generation) : person.generation;
        }
        person[key] = value;
    }
}

function applyFamilyFields(family, fields = {}) {
    const has = (key) => Object.prototype.hasOwnProperty.call(fields, key);
    if (has('marriage_date')) family.marriage_date = toIsoDate(fields.marriage_date);
    if (has('marriage_date_precision')) family.marriage_date_precision = core.normalizePrecision(fields.marriage_date_precision);
    if (has('relationship_status')) family.relationship_status = core.normalizeRelationshipStatus(fields.relationship_status);
    if (has('ended_at')) family.ended_at = toIsoDate(fields.ended_at);
    if (has('ended_at_precision')) family.ended_at_precision = core.normalizePrecision(fields.ended_at_precision);
    if (has('relation_note')) family.relation_note = normalizeOptionalText(fields.relation_note);
    if (has('union_type')) family.union_type = core.normalizeUnionType(fields.union_type);
    if (has('wife_rank')) family.wife_rank = normalizeRank(fields.wife_rank);
    if (has('husband_rank')) family.husband_rank = normalizeRank(fields.husband_rank);
    if (has('source_type')) family.source_type = normalizeSourceType(fields.source_type);
    if (has('source_note')) family.source_note = normalizeOptionalText(fields.source_note);
    if (has('visibility')) family.visibility = fields.visibility === 'managers' ? 'managers' : 'public';
    if (family.relationship_status === 'active' && has('relationship_status')) {
        family.ended_at = has('ended_at') ? family.ended_at : null;
    }
}

// Cùng một cặp cha mẹ, không kể vai: khớp khóa duy nhất uk_families_clan_spouse_pair (kể cả khi thiếu một người).
const isSameCouple = (family, first, second) => {
    const [father, mother, a, b] = [family.father_id, family.mother_id, first, second].map((id) => core.toId(id));
    return (father === a && mother === b) || (father === b && mother === a);
};

function newFamily(id, clanId, fatherId, motherId) {
    return {
        id,
        clan_id: clanId,
        father_id: core.toId(fatherId),
        mother_id: core.toId(motherId),
        marriage_date: null,
        marriage_date_precision: 'exact',
        relationship_status: 'active',
        ended_at: null,
        ended_at_precision: 'exact',
        relation_note: null,
        union_type: 'marriage',
        wife_rank: null,
        husband_rank: null,
        source_type: null,
        source_note: null,
        visibility: 'public',
    };
}

module.exports = {
    toIsoDate, normalizeSourceType, normalizeOptionalText, applyPersonFields, applyFamilyFields, newFamily, isSameCouple,
};
