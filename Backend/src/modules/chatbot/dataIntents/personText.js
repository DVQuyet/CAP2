// Câu chữ về một người: giới thiệu, từng mục hồ sơ (sinh, mất, tuổi, quê, tiểu sử). Không đọc DB.
const { plainLower } = require('../text/vietnameseText');
const relationshipEngine = require('../relationshipEngine');
const { formatDateWithPrecision, ageOf, relativesOf, dateParts, isoDate } = require('../chatbotFormat');

// Cột DATE đọc từ DB là một ngày trên lịch (mysql2 trả nửa đêm giờ máy chủ), không phải một thời điểm: isoDate đọc đúng ngày đó
// ở mọi múi giờ, không đổi sang giờ Việt Nam.
const formatDateOnly = (value) => isoDate(value) || null;

function formatPersonSummary(person = {}) {
    const details = [
        person.generation ? `đời thứ ${person.generation}` : null,
        person.branch ? `chi/nhánh ${person.branch}` : null,
        person.birth_date ? `sinh năm ${dateParts(person.birth_date)?.year}` : null,
        person.death_date ? `mất năm ${dateParts(person.death_date)?.year}` : null,
        person.role_name ? `vai trò ${person.role_name}` : null,
    ].filter(Boolean);
    return details.length ? ` Người này thuộc ${details.join(', ')}.` : '';
}

function displayQueryName(value) {
    return String(value || '')
        .split(/\s+/)
        .filter(Boolean)
        .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
        .join(' ');
}

// Chỉ gửi cho LLM những trường hồ sơ cần thiết để trả lời.
function profileFieldsForQuestion(person, message) {
    const text = plainLower(message);
    const wants = (pattern) => pattern.test(text);
    const asksOverview = wants(/thong tin|gioi thieu|ke ve|la ai/);
    return {
        id: person.id,
        display_name: person.display_name,
        gender: person.gender,
        generation: person.generation,
        branch: person.branch,
        birth_date: formatDateOnly(person.birth_date),
        death_date: formatDateOnly(person.death_date),
        is_living: person.is_living,
        hometown: person.hometown,
        ...(asksOverview || wants(/tieu su|cuoc doi/) ? { bio: person.bio } : {}),
        ...(wants(/ghi chu/) ? { note: person.note } : {}),
    };
}

// "03-10" -> "10/3 âm lịch"
function lunarAnniversaryText(value) {
    const match = String(value || '').match(/^(\d{1,2})-(\d{1,2})$/);
    return match ? `${Number(match[2])}/${Number(match[1])} âm lịch` : null;
}

function livingState(person) {
    if (person.is_living === null || person.is_living === undefined) return null;
    return Number(person.is_living) === 1;
}

// "X là ai": đời, cha mẹ, vợ/chồng, con, sinh/mất, quê, tiểu sử.
function personOverview(person, graph) {
    const nameOf = relationshipEngine.personName;
    const name = nameOf(person);
    const relatives = graph ? relativesOf(graph, person.id) : null;
    const parts = [];
    if (person.generation) parts.push(`đời thứ ${person.generation}`);
    if (relatives) {
        const parents = [relatives.father, relatives.mother].filter(Boolean).map(nameOf);
        if (parents.length) parts.push(`con của ${parents.join(' và ')}`);
        if (relatives.adoptiveParents.length) parts.push(`con nuôi của ${relatives.adoptiveParents.map(nameOf).join(', ')}`);
        if (relatives.spouses.length) parts.push(`${Number(person.gender) === 2 ? 'chồng' : 'vợ'}: ${relatives.spouses.map(nameOf).join(', ')}`);
        if (relatives.children.length) parts.push(`con: ${relatives.children.map(nameOf).join(', ')}`);
    }
    const birth = formatDateWithPrecision(person.birth_date, person.birth_date_precision || 'exact');
    const death = formatDateWithPrecision(person.death_date, person.death_date_precision || 'exact');
    if (birth) parts.push(`sinh ${birth}`);
    if (livingState(person) === false) parts.push(death ? `mất ${death}` : 'đã mất');
    if (person.hometown) parts.push(`quê ${person.hometown}`);
    let text = parts.length ? `${name}: ${parts.join('; ')}.` : `${name} có trong gia phả nhưng chưa có thêm thông tin.`;
    if (person.bio) text += ` ${String(person.bio).trim()}`;
    return text;
}

// Trả đúng thông tin được hỏi thay cho một mẫu cố định.
function personFieldAnswer(person, subtype, graph) {
    const name = relationshipEngine.personName(person);
    const living = livingState(person);
    const birth = formatDateWithPrecision(person.birth_date, person.birth_date_precision || 'exact');
    const death = formatDateWithPrecision(person.death_date, person.death_date_precision || 'exact');
    const age = ageOf(person);
    const ageText = age ? `${age.approximate ? 'khoảng ' : ''}${age.age} tuổi` : null;
    const anniversary = lunarAnniversaryText(person.death_anniversary_lunar);
    switch (subtype) {
        case 'birth_info':
            return birth ? `${name} sinh ${birth}.` : `Gia phả chưa ghi ngày sinh của ${name}.`;
        case 'death_info':
            if (living === true) return `${name} hiện còn sống theo dữ liệu gia phả.`;
            if (death) return `${name} mất ${death}${ageText ? `, hưởng thọ ${ageText}` : ''}.${anniversary ? ` Ngày giỗ: ${anniversary}.` : ''}`;
            if (living === false) return `${name} đã mất nhưng gia phả chưa ghi ngày mất.${anniversary ? ` Ngày giỗ: ${anniversary}.` : ''}`;
            return `Gia phả chưa ghi ${name} còn sống hay đã mất.`;
        case 'alive_info':
            if (living === true) return `${name} còn sống${ageText ? ` (${ageText})` : ''}.`;
            if (living === false) return `${name} đã mất${death ? ` (${death})` : ''}.`;
            return `Gia phả chưa ghi ${name} còn sống hay đã mất.`;
        case 'age_info':
            if (!age) return `Gia phả chưa đủ dữ liệu ngày sinh để tính tuổi của ${name}.`;
            return living === false
                ? `${name} đã mất${death ? ` ${death}` : ''}, hưởng thọ ${ageText}.`
                : `${name} năm nay ${ageText}${birth ? ` (sinh ${birth})` : ''}.`;
        case 'hometown_info':
            return person.hometown ? `Quê quán của ${name}: ${person.hometown}.` : `Gia phả chưa ghi quê quán của ${name}.`;
        case 'contact_info':
            return `Trợ lý không cung cấp số điện thoại hay email của ${name}; bạn có thể xem trong hồ sơ thành viên nếu có quyền.`;
        case 'address_info':
            return `Trợ lý không cung cấp địa chỉ nơi ở của ${name}; bạn có thể xem trong hồ sơ thành viên nếu có quyền.`;
        case 'bio_info':
            return person.bio ? `Tiểu sử ${name}: ${String(person.bio).trim()}` : `Gia phả chưa có tiểu sử của ${name}.`;
        default:
            return personOverview(person, graph);
    }
}

module.exports = { formatDateOnly, formatPersonSummary, displayQueryName, profileFieldsForQuestion, personFieldAnswer };
