// Liệt kê thành viên một đời ("Đời thứ 4 có những ai?"). Đọc đồ thị gia phả đã lọc theo quyền người xem
// (relationshipEngine.loadClanGraph: bỏ người đã lưu trữ, ẩn quan hệ nhạy cảm); chỉ trả tên và năm sinh, không trả liên hệ.
const relationshipEngine = require('./relationshipEngine');
const { birthYearOf } = require('./chatbotFormat');

const MAX_NAMES = 30;

const birthYear = (person) => birthYearOf(person);

// Hàm thuần: câu trả lời từ danh sách người của đời đó.
function describeGeneration(generation, people, status = null) {
    const word = status === 'deceased' ? 'đã mất' : 'còn sống';
    const scope = generation ? `đời thứ ${generation}` : 'gia phả';
    if (!people.length) {
        return status
            ? `Theo dữ liệu gia phả hiện tại, ${scope} chưa ghi ai ${word}.`
            : `Theo dữ liệu gia phả hiện tại, chưa có ai được ghi ở đời thứ ${generation}.`;
    }
    const sorted = people.slice().sort((a, b) => (birthYear(a) || 9999) - (birthYear(b) || 9999) || a.id - b.id);
    const names = sorted.slice(0, MAX_NAMES).map((person) => {
        const year = birthYear(person);
        return `${relationshipEngine.personName(person)}${year ? ` (${year})` : ''}`;
    });
    const more = sorted.length > MAX_NAMES ? ` và ${sorted.length - MAX_NAMES} người khác` : '';
    return `Theo dữ liệu gia phả hiện tại, ${scope} có ${sorted.length} người${status ? ` ${word}` : ''}: ${names.join(', ')}${more}.`;
}

async function handleGenerationMembers({ clanId, parsed }) {
    const generation = Number(parsed.entities?.generation) || null;
    const status = parsed.entities?.status || null;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const people = [...graph.people.values()]
        .filter((person) => !generation || Number(person.generation) === generation)
        .filter((person) => !status || (Number(person.is_living) === 0) === (status === 'deceased'));
    return {
        success: true,
        intent: parsed.intent,
        answer: describeGeneration(generation, people, status),
        confidence: parsed.confidence || 0.88,
        people: people.slice(0, MAX_NAMES).map((person) => ({ id: person.id, name: relationshipEngine.personName(person) })),
    };
}

module.exports = { handleGenerationMembers, describeGeneration };
