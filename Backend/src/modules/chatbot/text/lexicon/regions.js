// Vùng miền của các cách gọi xưng hô trong lexicon/kinship.js (L12). Chỉ ghi chữ có dấu.
// Tên vùng trùng với region trong clans.genealogy_policy (regionalKinshipProfile.js): north, central, south.
// Cách gọi không có ở đây là cách gọi chung cả nước ("ba" = cha đọc ở typingNormalizer, không nằm trong forms). Bảng chỉ để nhận diện và gợi ý, không đổi nghĩa từ:
// từ cùng chữ khác nghĩa theo vùng ("anh hai", "cô ba", "mợ") chưa tách cách đọc, xem docs/VIEC_CHUA_LAM.md.
const REGION_FORMS = {
    north: ['bố', 'thầy', 'u', 'bầm', 'thầy u', 'thầy bầm', 'bố mẹ', 'cụ', 'kỵ'],
    central: ['bọ', 'mạ', 'bọ mạ', 'o', 'mệ', 'ôn', 'cố'],
    south: ['tía', 'má', 'ba má', 'tía má', 'ba mẹ', 'ông sơ', 'bà sơ', 'cố', 'dượng'],
};

const REGIONS = Object.keys(REGION_FORMS);

// Các vùng dùng cách gọi `form` (rỗng = dùng chung).
function regionsOf(form) {
    return REGIONS.filter((region) => REGION_FORMS[region].includes(form));
}

// Cách gọi có thuộc vùng `region` hoặc dùng chung không.
function isFormOfRegion(form, region) {
    const regions = regionsOf(form);
    return regions.length === 0 || regions.includes(region);
}

module.exports = { REGION_FORMS, REGIONS, regionsOf, isFormOfRegion };
