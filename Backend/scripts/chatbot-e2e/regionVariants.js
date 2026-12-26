// Bản sao của dòng họ mẫu có clans.genealogy_policy ghi rõ vùng (L12), để đo từ khác nghĩa theo vùng ("mợ", "chú năm").
// Mỗi bản có clan id riêng để đồ thị đệm của relationshipEngine không lẫn với bản gốc (vùng nằm trong đồ thị).
function withRegion(base, region, clanId) {
    return {
        ...base,
        clanId,
        people: base.people.map((row) => ({ ...row, clan_id: clanId })),
        families: base.families.map((row) => ({ ...row, clan_id: clanId })),
        clan: { ...base.clan, id: clanId, genealogy_policy: JSON.stringify({ region }) },
    };
}

const buildLeSisters = require('./datasetLeSisters');
const buildInLaws = require('./datasetInLaws');

module.exports = function regionVariants(datasets, helpers) {
    const leSisters = buildLeSisters(datasets.le, 414); // "chị hai" của Lê Thị Na (hai chị ruột)
    return {
        leSisters,
        inLaws: buildInLaws(datasets.accent, 415, helpers), // dâu rể (L15)
        leSistersSouth: withRegion(leSisters, 'south', 514),
        leSistersNorth: withRegion(leSisters, 'north', 614),
        accentSouth: withRegion(datasets.accent, 'south', 115),
        accentNorth: withRegion(datasets.accent, 'north', 215),
        accentHidden: require('./datasetAccentHidden')(datasets.accent, 715), // L15: người không nối, quan hệ nhạy cảm
        profile: require('./datasetProfile')(helpers), // quê quán, mệnh, hồ sơ còn thiếu
        leSouth: withRegion(datasets.le, 'south', 114),
        leNorth: withRegion(datasets.le, 'north', 214),
        leCentral: withRegion(datasets.le, 'central', 314),
        wide: require('./datasetWide')(helpers), // 7 đời: chắt, chút, họ ba đời, vợ kế, con riêng, thông gia, hai chi
    };
};
