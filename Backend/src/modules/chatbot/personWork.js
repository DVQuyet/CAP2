// Trả lời "X làm nghề gì" và "X làm gì / đang làm gì" (intents/personExtra.js, intents/personActivity.js).
// Gia phả không có mục nghề nghiệp, cũng không theo dõi việc ai đang làm: nói rõ giới hạn, không đoán.
// Nếu hồ sơ có tiểu sử thì trích tiểu sử (thường ghi nghề, chức vụ). Thành viên thường: che SĐT/email/địa chỉ lẫn trong
// tiểu sử như ở câu "tiểu sử của X" (dataIntentHandlers.hideContactsInProfileText).
const db = require('../../config/db');
const relationshipEngine = require('./relationshipEngine');
const { loadClanContactPattern, redactContactText } = require('./contactText');

const BIO_LIMIT = 300;

async function readBio(clanId, personId, viewerPersonId) {
    const [rows] = await db.query('SELECT id, bio FROM people WHERE clan_id = ? AND id IN (?)', [clanId, personId]);
    const bio = String(rows?.[0]?.bio || '').trim();
    if (!bio || relationshipEngine.currentTier() !== 'public') return bio;
    const rules = await loadClanContactPattern(clanId, viewerPersonId).catch(() => null);
    return redactContactText(bio, rules);
}

// Hàm thuần: câu trả lời theo loại câu hỏi và tiểu sử đã đọc (đã che liên hệ nếu cần).
function describeWork({ name, kind, now = false, bio = '' }) {
    const short = bio.length > BIO_LIMIT ? `${bio.slice(0, BIO_LIMIT).trim()}…` : bio;
    const fromBio = short ? `Tiểu sử của ${name} ghi: "${short}"` : `Hồ sơ của ${name} chưa có tiểu sử.`;
    if (kind === 'job') return `Gia phả không có mục nghề nghiệp riêng. ${short ? fromBio : `Hồ sơ của ${name} chưa có tiểu sử để xem nghề.`}`;
    const limit = now
        ? `Gia phả chỉ ghi thông tin dòng họ, không ghi việc ${name} đang làm lúc này; cũng không có mục nghề nghiệp riêng.`
        : `Gia phả không có mục nghề nghiệp và không ghi việc hằng ngày, nên tôi chưa biết ${name} làm nghề gì hay đang làm gì.`;
    return `${limit} ${fromBio}`;
}

async function answerWork({ clanId, currentMemberId, person, kind, now }) {
    const bio = await readBio(clanId, person.id, currentMemberId).catch(() => '');
    return describeWork({ name: relationshipEngine.personName(person), kind, now, bio });
}

module.exports = { answerWork, describeWork };
