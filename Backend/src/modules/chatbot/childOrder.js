// Thứ tự con của một người trong gia phả (sort_order rồi năm sinh), dùng chung cho câu "con cả/con út/con thứ N của X"
// (chatbotController.handleListChildren) và "X là con thứ mấy" (childOrderHandler.js). Hàm thuần trên đồ thị đã tải.
// Chuyển nguyên văn từ chatbotController.js.

const { isoDate } = require('./chatbotFormat');

// Con của một người, sắp theo thứ tự trong gia phả (sort_order) rồi năm sinh, kèm loại con.
function orderedChildrenOf(graph, personId) {
    const id = Number(personId);
    const rows = [];
    const seen = new Set();
    for (const family of graph.families.values()) {
        if (Number(family.father_id) !== id && Number(family.mother_id) !== id) continue;
        for (const row of graph.childrenByFamily.get(Number(family.id)) || []) {
            const person = graph.people.get(Number(row.person_id));
            if (!person || seen.has(Number(person.id))) continue;
            seen.add(Number(person.id));
            rows.push({ person, row, childType: String(row.child_type || 'biological') });
        }
    }
    const order = (item) => (Number(item.row.sort_order) > 0 ? Number(item.row.sort_order) : 999);
    return rows.sort((a, b) => order(a) - order(b)
        || (isoDate(a.person.birth_date) || '9999').localeCompare(isoDate(b.person.birth_date) || '9999')
        || Number(a.person.id) - Number(b.person.id));
}

module.exports = { orderedChildrenOf };
