// Danh sách tên kèm năm sinh dùng chung cho các câu trả lời liệt kê người, xếp theo năm sinh. Hàm thuần.
const relationshipEngine = require('./relationshipEngine');
const { birthYearOf } = require('./chatbotFormat');

const MAX_NAMES = 30;

const label = (person) => {
    const year = birthYearOf(person);
    return `${relationshipEngine.personName(person)}${year ? ` (${year})` : ''}`;
};

const byBirthYear = (people) => people.slice().sort((a, b) => (birthYearOf(a) || 9999) - (birthYearOf(b) || 9999) || a.id - b.id);

function listText(people, max = MAX_NAMES) {
    const sorted = byBirthYear(people);
    const rest = sorted.length - max;
    return `${sorted.slice(0, max).map(label).join(', ')}${rest > 0 ? ` và ${rest} người khác` : ''}`;
}

module.exports = { MAX_NAMES, label, byBirthYear, listText };
