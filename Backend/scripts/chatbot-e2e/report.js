// In kết quả bộ đo trợ lý; trả số câu đúng và các nhóm dưới ngưỡng để quyết định mã thoát.
const { unhandledSql } = require('./fakeDb');

function printReport({ results, conversation, treeFieldProblems, showAll, groupMinimums }) {
    const print = (row) => console.log(`${row.ok ? '✔' : '✘'} [${row.status} ${row.intent}] ${row.question}${row.personIds ? ` ids=[${row.personIds}] msg=${row.messageId}` : ''}\n    → ${row.answer.replace(/\n/g, ' ').slice(0, 220)}${row.note ? `  (${row.note})` : ''}`);
    for (const group of [...new Set(results.map((row) => row.group))]) {
        const rows = results.filter((row) => row.group === group);
        console.log(`\n## ${group}: ${rows.filter((row) => row.ok).length}/${rows.length}`);
        rows.filter((row) => showAll || !row.ok).forEach(print);
    }
    console.log(`\n## Hội thoại nối tiếp: ${conversation.filter((row) => row.ok).length}/${conversation.length}`);
    conversation.filter((row) => showAll || !row.ok).forEach(print);

    const passed = results.filter((row) => row.ok).length;
    const times = results.map((row) => row.ms).sort((a, b) => a - b);
    console.log(`\nĐúng ${passed}/${results.length} câu (${Math.round((passed / results.length) * 100)}%), hội thoại ${conversation.filter((row) => row.ok).length}/${conversation.length}.`);
    console.log(`Thời gian xử lý trong máy (không tính DB thật và Groq): trung vị ${times[Math.floor(times.length / 2)].toFixed(1)}ms, chậm nhất ${times[times.length - 1].toFixed(1)}ms.`);
    console.log(`Trường personIds/relationshipPath: ${treeFieldProblems.length ? `thiếu ở ${treeFieldProblems.length} câu` : 'đủ ở mọi câu'}.`);
    treeFieldProblems.forEach((item) => console.log(`  thiếu: ${item}`));
    if (unhandledSql.size) {
        console.log('\nCâu SQL chưa được giả lập (kết quả có thể thiếu):');
        for (const [sql, count] of unhandledSql) console.log(`  ${count}× ${sql}`);
    }
    const askedAgain = results.filter((row) => /Bạn muốn hỏi|người khớp|người tên/.test(row.answer)).length;
    const notUnderstood = results.filter((row) => row.intent === 'unknown').length;
    console.log(`Hỏi lại ${askedAgain}/${results.length} câu, chưa hiểu (unknown) ${notUnderstood}/${results.length} câu.`);
    const weakGroups = groupMinimums.filter(([name, minimum]) => results.filter((row) => row.group === name && row.ok).length < Number(minimum));
    weakGroups.forEach(([name, minimum]) => console.log(`Nhóm "${name}" dưới ngưỡng ${minimum}.`));
    return { passed, weakGroups };
}

module.exports = { printReport };
