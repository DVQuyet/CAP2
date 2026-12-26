// Bảng từ xưng hô theo vai, giới tính và vùng miền (hàm thuần, không đọc đồ thị). Dùng bởi kinshipConsanguine, kinshipAffinal, kinshipNaming.
const { MALE, FEMALE } = require('./kinshipGraph');

const REGIONS = ['north', 'central', 'south'];

const normalizeRegion = (value) => (REGIONS.includes(value) ? value : 'north');

// Giới tính đã ghi; hồ sơ bỏ trống thì theo vai cha/mẹ trong gia đình (kinshipRows.markRoleGenders).
const genderOf = (person) => {
    const gender = person?.gender || person?.roleGender;
    return gender === MALE || gender === FEMALE ? gender : null;
};

const pick = (person, male, female, unknown) => {
    const gender = genderOf(person);
    if (gender === MALE) return male;
    if (gender === FEMALE) return female;
    return unknown ?? `${male}/${female}`;
};

const DESCENDANT_TERMS = ['', 'con', 'cháu', 'chắt', 'chút', 'chít'];
const descendantTerm = (depth) => DESCENDANT_TERMS[depth] || `hậu duệ đời thứ ${depth}`;
// Con cháu bàng hệ thấp hơn `gap` đời: ai gọi mình bằng ông/bà thì là "cháu", chỉ người gọi mình bằng cụ mới là "chắt".
const collateralTerm = (gap) => descendantTerm(Math.max(2, gap));

const ancestorTerm = (depth, target, side, region) => {
    if (depth === 1) return pick(target, 'cha', 'mẹ');
    const sideSuffix = side === 'paternal' ? ' nội' : side === 'maternal' ? ' ngoại' : '';
    if (depth === 2) return `${pick(target, 'ông', 'bà')}${sideSuffix}`;
    if (depth === 3) {
        return region === 'north'
            ? `cụ${sideSuffix || pick(target, ' ông', ' bà', '')}`
            : `${pick(target, 'ông cố', 'bà cố', 'ông/bà cố')}${sideSuffix}`;
    }
    if (depth === 4) {
        return region === 'south'
            ? pick(target, 'ông sơ', 'bà sơ', 'ông/bà sơ')
            : pick(target, 'kỵ ông', 'kỵ bà', 'kỵ');
    }
    return `tổ tiên đời thứ ${depth} (${pick(target, 'nam', 'nữ', 'chưa rõ giới tính')})`;
};

// Từ xưng hô với anh/chị/em của cha/mẹ (P = cha/mẹ trên đường đi, seniority = vai của người được gọi so với P).
// seniority: 'senior' | 'junior' | null.
const parentSiblingTerm = (target, parentGender, seniority, region) => {
    const male = genderOf(target) === MALE;
    const female = genderOf(target) === FEMALE;
    if (!male && !female && parentGender) {
        // Chưa rõ giới tính: gộp cách gọi của nam và nữ cùng vai ("bác" ở miền Bắc, "bác/cô" ở miền Nam, "chú/cô").
        const terms = [MALE, FEMALE].flatMap((gender) => parentSiblingTerm({ gender }, parentGender, seniority, region).split('/'));
        return [...new Set(terms)].join('/');
    }
    if (parentGender === MALE) {
        if (male) return seniority === 'senior' ? 'bác' : seniority === 'junior' ? 'chú' : 'bác/chú';
        if (female) {
            if (region === 'central') return 'o';
            if (region === 'north') return seniority === 'senior' ? 'bác' : seniority === 'junior' ? 'cô' : 'bác/cô';
            return 'cô';
        }
    }
    if (parentGender === FEMALE) {
        if (male) {
            if (region === 'north') return seniority === 'senior' ? 'bác' : seniority === 'junior' ? 'cậu' : 'bác/cậu';
            return 'cậu';
        }
        if (female) {
            if (region === 'north') return seniority === 'senior' ? 'bác' : seniority === 'junior' ? 'dì' : 'bác/dì';
            return 'dì';
        }
    }
    return pick(target, 'bác/chú/cậu', 'bác/cô/dì', 'bác/chú/cô/cậu/dì');
};

// Vợ/chồng của người được gọi bằng `term` (bác, chú, cô, cậu, dì...).
const parentSiblingSpouseTerm = (term, relative, region) => {
    const relativeMale = genderOf(relative) === MALE;
    if (term === 'chú') return 'thím';
    if (term === 'cậu') return region === 'central' ? 'mự' : 'mợ';
    if (term === 'bác') return relativeMale ? 'bác gái' : 'bác trai';
    if (term === 'cô' || term === 'o' || term === 'dì') return 'dượng';
    if (term === 'bác/chú') return 'bác gái/thím';
    if (term === 'bác/cậu') return 'bác gái/mợ';
    if (term === 'bác/cô' || term === 'bác/dì') return 'bác trai/dượng';
    return relativeMale ? 'thím/mợ/bác gái' : 'dượng/bác trai';
};

const seniorityWord = (value) => (value === -1 ? 'senior' : value === 1 ? 'junior' : null);

const sideOfParent = (parent) => (genderOf(parent) === MALE ? 'paternal' : genderOf(parent) === FEMALE ? 'maternal' : null);

const halfSiblingSuffix = (kind) => {
    if (kind === 'half_paternal') return ' cùng cha khác mẹ';
    if (kind === 'half_maternal') return ' cùng mẹ khác cha';
    return '';
};

module.exports = {
    REGIONS,
    normalizeRegion,
    genderOf,
    pick,
    descendantTerm,
    collateralTerm,
    ancestorTerm,
    parentSiblingTerm,
    parentSiblingSpouseTerm,
    seniorityWord,
    sideOfParent,
    halfSiblingSuffix,
};
