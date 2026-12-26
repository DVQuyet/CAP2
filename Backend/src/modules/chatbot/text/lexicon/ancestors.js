// Một cụ có thể mang nhãn "cụ nội" ở miền Bắc và "bà cố nội" ở miền Nam.
// Giữ giới và phía của từng bước, kể cả khi cụm đó nằm giữa một chuỗi quan hệ.
const SIDES = [
    ['', null, 'parent'],
    [' nội', 'paternal', 'father'],
    [' ngoại', 'maternal', 'mother'],
];
const TITLES = [['ông', 1, 'father'], ['bà', 2, 'mother']];

const ANCESTORS = SIDES.flatMap(([suffix, side, first]) => [
    {
        key: `cụ${suffix}`, depth: 3, side,
        forms: [`cụ${suffix}`, `cố${suffix}`, ...(!side ? ['cụ tổ'] : [])],
        noPlain: side ? [] : ['cụ tổ'], qualifiers: ['nội', 'ngoại'],
    },
    ...TITLES.flatMap(([title, gender, last]) => [
        {
            key: `cụ ${title}${suffix}`, depth: 3, side, gender,
            forms: [`cụ ${title}${suffix}`, `${title} cố${suffix}`],
            noPlain: [`${title} cố${suffix}`], // "ba co" còn là "bà cô"
            edges: [first, 'parent', last],
        },
        {
            key: `${title} sơ${suffix}`, depth: 4, side, gender,
            forms: [`${title} sơ${suffix}`, `kỵ ${title}${suffix}`, `${title} kỵ${suffix}`],
            noPlain: [`${title} sơ${suffix}`],
            edges: [first, 'parent', 'parent', last],
        },
    ]),
]);

module.exports = { ANCESTORS };
