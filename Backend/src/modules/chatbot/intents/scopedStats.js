// Câu xếp hạng tuổi và đếm nam/nữ có giới hạn phạm vi: "Ai lớn tuổi nhất bên ngoại?", "Ai trẻ nhất đời thứ 3?",
// "Đời thứ 3 có mấy nam?", "Họ mình có bao nhiêu phụ nữ?". Trước đây phạm vi bị bỏ qua nên trả lời cho cả họ.
const { stripQuestionNoise } = require('./shared');
const { words } = require('./accentMatch');

const OLDEST = words('\\b(?:lớn tuổi nhất|cao tuổi nhất|già nhất|nhiều tuổi nhất|cao niên nhất)\\b');
const YOUNGEST = words('\\b(?:nhỏ tuổi nhất|trẻ nhất|ít tuổi nhất|bé nhất)\\b');
const PATERNAL = words('\\bbên nội\\b');
const MATERNAL = words('\\bbên ngoại\\b');
const GENERATION = words('\\b(?:đời|thế hệ)\\s*(?:thứ\\s*)?(?<generation>\\d{1,3})\\b');
const COUNT = words('\\b(?:bao nhiêu|mấy|số lượng|tổng số|đếm)\\b');
const MEN = words('\\b(?:(?:bao nhiêu|mấy) (?:người )?(?:nam|đàn ông|nam giới)|(?:số lượng|tổng số|đếm) (?:nam|đàn ông))\\b');
const WOMEN = words('\\b(?:(?:bao nhiêu|mấy) (?:người )?(?:nữ|phụ nữ|đàn bà|nữ giới)|(?:số lượng|tổng số|đếm) (?:nữ|phụ nữ))\\b');
const CLAN_WIDE = words('\\b(?:đàn ông|đàn bà|phụ nữ|nam giới|nữ giới)\\b');

// "Ai sinh năm 1963?", "Trong họ những ai sinh tháng 9?"
const BORN_IN = words('^(?:trong (?:họ|dòng họ|gia phả) )?(?:có )?(?:những )?ai (?:là người )?sinh (?:vào |trong )?(?<unit>năm|tháng) (?<value>\\d{1,4})(?: không)?$');
const YEAR_UNIT = words('^năm$');

function parseBornIn(text) {
    const found = BORN_IN.match(text);
    if (!found) return null;
    const value = Number(found.groups.value);
    const year = YEAR_UNIT.test(found.groups.unit);
    if (year ? value < 1000 : value < 1 || value > 12) return null;
    return { intent: 'scoped_stats', confidence: 0.88, entities: year ? { birthYear: value } : { birthMonth: value } };
}

function parseScopedStats(message) {
    const text = stripQuestionNoise(message);
    const born = parseBornIn(text);
    if (born) return born;
    const found = GENERATION.match(text);
    const generation = found ? Number(found.groups.generation) : null;
    const side = (MATERNAL.test(text) && 'maternal') || (PATERNAL.test(text) && 'paternal') || null;
    const rank = (OLDEST.test(text) && 'oldest') || (YOUNGEST.test(text) && 'youngest') || null;
    if (rank) {
        return side || generation ? { intent: 'scoped_stats', confidence: 0.88, entities: { rank, side, generation } } : null;
    }
    // Đếm nam/nữ: có đời thì lọc theo đời; không có đời thì chỉ nhận các từ parser thống kê cũ chưa hiểu.
    const gender = (MEN.test(text) && 'male') || (WOMEN.test(text) && 'female') || null;
    if (!gender || side || !COUNT.test(text) || (!generation && !CLAN_WIDE.test(text))) return null;
    return { intent: 'scoped_stats', confidence: 0.88, entities: { gender, generation } };
}

module.exports = { parseScopedStats };
