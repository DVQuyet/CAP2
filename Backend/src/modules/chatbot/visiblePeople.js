// Danh sách người mà NGƯỜI HỎI được thấy, lấy từ đồ thị của relationshipEngine: đã bỏ hồ sơ lưu trữ và,
// với thành viên thường, bỏ người chỉ xuất hiện qua quan hệ nhạy cảm (families.visibility = 'managers').
// Mọi câu trả lời dạng danh sách, đếm, "ai lớn tuổi nhất" phải đi qua đây thay vì đọc thẳng bảng people,
// nếu không trợ lý sẽ kể tên người mà chính cây gia phả đang ẩn với người hỏi.
const relationshipEngine = require('./relationshipEngine');

async function loadVisiblePeople(clanId) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    return [...graph.people.values()];
}

async function visiblePersonIds(clanId) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    return new Set(graph.people.keys());
}

const sameNumber = (left, right) => Number(left) === Number(right);
const nameOf = (person) => String(person.display_name || '');
const byName = (left, right) => nameOf(left).localeCompare(nameOf(right), 'vi') || Number(left.id) - Number(right.id);

// Người cùng số đời với một người (không kể chính người đó), xếp theo tên.
function peopleOfGeneration(people, generation, excludeId = null) {
    return people
        .filter((person) => sameNumber(person.generation, generation) && !sameNumber(person.id, excludeId))
        .sort(byName);
}

// Số liệu theo từng đời, cùng dạng với câu GROUP BY generation trước đây.
function generationStats(people) {
    const rows = new Map();
    for (const person of people) {
        const generation = person.generation ?? null;
        if (!rows.has(generation)) rows.set(generation, { generation, count: 0, male_count: 0, female_count: 0, living_count: 0 });
        const row = rows.get(generation);
        row.count += 1;
        if (Number(person.gender) === 1) row.male_count += 1;
        if (Number(person.gender) === 2) row.female_count += 1;
        if (Number(person.is_living) === 1) row.living_count += 1;
    }
    return [...rows.values()].sort((left, right) => {
        if (left.generation === null) return -1; // MySQL xếp NULL trước khi ORDER BY tăng dần
        if (right.generation === null) return 1;
        return Number(left.generation) - Number(right.generation);
    });
}

function branchCount(people) {
    return new Set(people.map((person) => String(person.branch || '').trim()).filter(Boolean)).size;
}

const birthTime = (person) => {
    if (!person.birth_date) return NaN;
    return new Date(person.birth_date).getTime();
};

// Người còn sống lớn tuổi nhất ('oldest') hoặc nhỏ tuổi nhất ('youngest') trong số có ghi ngày sinh.
function extremeLiving(people, which) {
    const direction = which === 'youngest' ? -1 : 1;
    const candidates = people.filter((person) => Number(person.is_living) === 1 && Number.isFinite(birthTime(person)));
    candidates.sort((left, right) => direction * (birthTime(left) - birthTime(right)) || Number(left.id) - Number(right.id));
    return candidates[0] || null;
}

module.exports = { loadVisiblePeople, visiblePersonIds, peopleOfGeneration, generationStats, branchCount, extremeLiving };
