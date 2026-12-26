// Thứ tự con của một người trong gia phả (sort_order rồi năm sinh), dùng chung cho câu "con cả/con út/con thứ N của X"
// (chatbotController.handleListChildren) và "X là con thứ mấy" (childOrderHandler.js). Hàm thuần trên đồ thị đã tải.
// Chuyển nguyên văn từ chatbotController.js.

const { isoDate } = require('./chatbotFormat');

const birthOf = (item) => isoDate(item.person.birth_date) || '';

// Trộn con của nhiều đời vợ/chồng. "Con thứ" (sort_order) đếm riêng trong từng gia đình nên không so được giữa hai gia đình:
// giữa các gia đình so ngày sinh; thiếu ngày sinh thì giữ thứ tự gia đình (vợ cả trước).
function mergeByBirth(groups) {
    const queues = groups.filter((group) => group.length).map((group) => [...group]);
    const merged = [];
    while (queues.length) {
        let pick = 0;
        if (queues.every((queue) => birthOf(queue[0]))) {
            queues.forEach((queue, index) => { if (birthOf(queue[0]) < birthOf(queues[pick][0])) pick = index; });
        }
        merged.push(queues[pick].shift());
        if (!queues[pick].length) queues.splice(pick, 1);
    }
    return merged;
}

// Con của một người: trong một gia đình sắp theo thứ tự ghi trong gia phả (sort_order) rồi năm sinh, kèm loại con.
function orderedChildrenOf(graph, personId) {
    const id = Number(personId);
    const seen = new Set();
    const order = (item) => (Number(item.row.sort_order) > 0 ? Number(item.row.sort_order) : 999);
    const rank = (family) => Number(family.wife_rank) || 99;
    const families = [...graph.families.values()]
        .filter((family) => Number(family.father_id) === id || Number(family.mother_id) === id)
        .sort((a, b) => rank(a) - rank(b) || Number(a.id) - Number(b.id));
    return mergeByBirth(families.map((family) => {
        const rows = [];
        for (const row of graph.childrenByFamily.get(Number(family.id)) || []) {
            const person = graph.people.get(Number(row.person_id));
            if (!person || seen.has(Number(person.id))) continue;
            seen.add(Number(person.id));
            rows.push({ person, row, childType: String(row.child_type || 'biological') });
        }
        return rows.sort((a, b) => order(a) - order(b)
            || (birthOf(a) || '9999').localeCompare(birthOf(b) || '9999')
            || Number(a.person.id) - Number(b.person.id));
    }));
}

module.exports = { orderedChildrenOf };
