// Từ cùng chữ khác nghĩa theo vùng (L12). Chỉ ghi chữ có dấu; tên vùng theo regions.js / clans.genealogy_policy.
//
//   - "mợ": miền Trung và miền Nam là vợ của cậu; miền Bắc dùng cả nghĩa đó lẫn cách gọi mẹ ("cậu mợ" = bố mẹ ở
//     gia đình Bắc xưa), nên chỉ biết vùng Bắc vẫn chưa đủ: hỏi lại.
//   - Thứ bậc bằng số ("anh hai", "cô ba", "chú năm"): miền Nam "hai" là con thứ nhất, miền Bắc "hai" là con thứ hai.
//     Miền Trung dùng cả hai cách (Huế theo Bắc, từ Quảng Nam vào theo Nam) nên không suy ra được.
// Vùng chưa rõ hoặc một vùng có nhiều nghĩa: controller tra dữ liệu cho từng nghĩa, khác người thì hỏi lại một lần
// (dạng hỏi lại chung của L10) rồi nhớ lựa chọn theo tài khoản. Hàm thuần.
const { REGIONS } = require('./regions');

const REGIONAL_SENSES = {
    mợ: {
        senses: ['mợ', 'mẹ'],
        byRegion: { north: null, central: 'mợ', south: 'mợ' },
        note: 'Cách gọi "mợ" khác nhau theo vùng (nhiều gia đình miền Bắc xưa gọi mẹ là mợ).',
        readings: { mợ: 'vợ của cậu', mẹ: 'mẹ (cách gọi của nhiều gia đình miền Bắc xưa)' },
    },
};

const KIN_ORDER_BY_REGION = { north: 'north', central: null, south: 'south' };

const isRegion = (region) => REGIONS.includes(region);

// Khóa xưng hô của một cụm -> thêm các nghĩa theo vùng (["mợ"] -> ["mợ", "mẹ"]); cụm khác giữ nguyên.
function withRegionalSenses(keys) {
    const list = Array.isArray(keys) ? keys : [];
    if (list.length !== 1 || !REGIONAL_SENSES[list[0]]) return list;
    return [...REGIONAL_SENSES[list[0]].senses];
}

// Từ có nghĩa theo vùng ứng với danh sách nghĩa đang mơ hồ (["mợ", "mẹ"] -> "mợ"), hoặc null.
function regionalWordOf(terms) {
    const list = Array.isArray(terms) ? terms : [];
    return Object.keys(REGIONAL_SENSES).find((word) => {
        const { senses } = REGIONAL_SENSES[word];
        return list.length === senses.length && senses.every((sense) => list.includes(sense));
    }) || null;
}

// Nghĩa của từ khi đã biết vùng: một nghĩa duy nhất, hoặc null (vùng chưa rõ hay vùng dùng nhiều nghĩa).
function senseForRegion(word, region) {
    const entry = REGIONAL_SENSES[word];
    return entry && isRegion(region) ? entry.byRegion[region] || null : null;
}

// Cách đếm thứ bậc theo vùng của dòng họ: 'south' | 'north' | null.
function kinOrderInterpForRegion(region) {
    return isRegion(region) ? KIN_ORDER_BY_REGION[region] : null;
}

// Câu giải thích khi hỏi lại, hoặc null nếu không phải từ theo vùng.
function regionalNote(terms) {
    const word = regionalWordOf(terms);
    return word ? REGIONAL_SENSES[word].note : null;
}

// Vùng chưa rõ mà chỉ một nghĩa có người: vẫn trả lời theo nghĩa đó (luật chung của L10), nhưng nói rõ đã hiểu
// theo nghĩa nào để người hỏi nhận ra nếu ý họ là nghĩa kia. null nếu không phải từ theo vùng.
function regionalReadingNote(terms, chosen) {
    const word = regionalWordOf(terms);
    const readings = word && REGIONAL_SENSES[word].readings;
    const other = Array.isArray(terms) ? terms.find((term) => term !== chosen) : null;
    if (!readings || !readings[chosen] || !readings[other]) return null;
    return `Tôi hiểu "${word}" là ${readings[chosen]}; gia phả chưa ghi nhận ${word} theo nghĩa ${readings[other]}.`;
}

// Thứ bậc bằng số ("anh ba") khi vùng chưa rõ mà chỉ một cách đếm có người: nói rõ đã đếm theo miền nào.
// order: kết quả orderFromWord (n = thứ tự theo cách đếm miền Nam). interp: 'south' | 'north'.
function kinOrderReadingNote(order, interp) {
    if (order?.kind !== 'num' || (interp !== 'south' && interp !== 'north')) return null;
    const label = `${order.kin} ${order.word}`;
    const south = `cách đếm miền Nam (con thứ ${order.n})`;
    const north = `cách đếm miền Bắc (con thứ ${order.n + 1})`;
    const [used, other] = interp === 'south' ? [south, north] : [north, south];
    return `Tôi hiểu "${label}" theo ${used}; gia phả chưa có ${label} theo ${other}.`;
}

module.exports = {
    REGIONAL_SENSES,
    regionalReadingNote,
    kinOrderReadingNote,
    withRegionalSenses,
    regionalWordOf,
    senseForRegion,
    kinOrderInterpForRegion,
    regionalNote,
};
