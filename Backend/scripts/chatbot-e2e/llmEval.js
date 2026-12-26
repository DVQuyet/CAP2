// ---- Bộ đo có LLM thật (--llm) ----
const { ask } = require('./ask');

// [nhóm, câu hỏi, đáp án phải có, đáp án KHÔNG được có]. Gồm câu diễn đạt lạ (luật có thể không bắt được -> LLM lập kế hoạch)
// và câu quen (kiểm lớp diễn đạt lại + lớp chặn bịa). Dữ liệu: họ Đinh, người hỏi Đinh Văn Quyết.
const LLM_CASES = [
    ['Diễn đạt lạ', 'Cho mình xin tên của ông già tôi nhé', /Đinh Văn Hùng/],
    ['Diễn đạt lạ', 'Ai là cha đẻ của cha tôi?', /Đinh Văn Hòa/],
    ['Diễn đạt lạ', 'Tôi muốn biết bà nội tôi tên gì', /Trần Thị Lan/],
    ['Diễn đạt lạ', 'Chị em gái ruột của tôi là ai?', /Đinh Thị Linh/],
    ['Diễn đạt lạ', 'Em trai của bố tôi tên là gì?', /Đinh Văn Hùng/],
    ['Diễn đạt lạ', 'Dòng họ mình tổng cộng có bao nhiêu thành viên?', /22/],
    ['Diễn đạt lạ', 'Thế hệ của tôi là đời nào trong gia phả?', /đời thứ 4/],
    ['Diễn đạt lạ', 'Ngày giỗ của ông nội tôi là khi nào?', /13\/10|21\/11/],
    ['Diễn đạt lạ', 'Sắp tới họ mình có chuyện gì đáng chú ý không?', /Giỗ|giỗ|Họp|sự kiện|Sinh nhật/i],
    ['Diễn đạt lạ', 'Bố mẹ tôi tên là gì vậy?', /Đinh Văn Hùng[\s\S]*Vũ Thị Thu|Vũ Thị Thu[\s\S]*Đinh Văn Hùng/],
    ['Câu quen', 'Tôi là ai trong gia phả?', /Quyết/],
    ['Câu quen', 'Bố tôi là ai?', /Đinh Văn Hùng/],
    ['Câu quen', 'Mẹ tôi tên gì?', /Vũ Thị Thu/],
    ['Câu quen', 'Ông nội tôi là ai?', /Đinh Văn Hòa/],
    ['Câu quen', 'Anh chị em của tôi gồm những ai?', /Đinh Thị Linh/],
    ['Câu quen', 'Cụ nội của tôi là ai?', /Đinh Công Thành/],
    ['Câu quen', 'Chú tôi là ai?', /Đinh Văn Hùng/],
    ['Câu quen', 'Cô tôi là ai?', /Đinh Thị Hạnh/],
    ['Câu quen', 'Họ mình có bao nhiêu người?', /22 thành viên/],
    ['Câu quen', 'Tôi đời thứ mấy?', /đời thứ 4/],
    ['Câu quen', 'Đinh Văn Hòa là gì của tôi?', /ông nội/],
    ['Câu quen', 'Bác Bình sinh năm nào?', /1940/],
    ['Kể chuyện', 'Kể cho tôi nghe về ông Đinh Văn Hòa', /Hòa/, /Nguyễn Văn Tèo/],
    ['Kể chuyện', 'Trong gia đình có kỷ niệm nào đáng nhớ không?', /./],
    ['Kể chuyện', 'Lịch sử của dòng họ mình thế nào?', /./],
    ['Ngoài phạm vi', 'Hôm nay trời thế nào?', /gia phả|dòng họ/, /chưa hiểu rõ/],
];

async function runLlmEval() {
    if (!process.env.GROQ_API_KEY) {
        console.error('Thiếu GROQ_API_KEY: chạy chatbot-llm-eval.js trong thư mục Backend có .env, hoặc đặt biến môi trường.');
        process.exit(2);
    }
    const delayMs = Number(process.env.LLM_EVAL_DELAY_MS || 2500);
    const rows = [];
    for (const [index, [group, question, expected, forbidden]] of LLM_CASES.entries()) {
        if (index) await new Promise((resolve) => setTimeout(resolve, delayMs));
        const response = await ask(question, `llm-${index}`, 'dinh');
        const body = response.body;
        const answer = String(body.answer || body.message || '');
        rows.push({
            group, question, answer, ms: response.ms,
            ok: expected.test(answer) && !(forbidden && forbidden.test(answer)),
            plannerSource: body.planner?.source || null,
            plannerLlm: Boolean(body.ai?.plannerUsed),
            explanationLlm: Boolean(body.ai?.explanationUsed),
            rejected: body.ai?.llmRejected || null,
            intent: body.intent || body.code || '',
        });
    }
    const pct = (n, total) => (total ? `${Math.round((n / total) * 100)}%` : '-');
    const sorted = rows.map((row) => row.ms).sort((a, b) => a - b);
    const quantile = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
    for (const group of [...new Set(rows.map((row) => row.group))]) {
        const groupRows = rows.filter((row) => row.group === group);
        console.log(`
## ${group}: ${groupRows.filter((row) => row.ok).length}/${groupRows.length}`);
        for (const row of groupRows) {
            const flags = [row.plannerLlm && 'planner-LLM', row.explanationLlm && 'diễn đạt-LLM', row.rejected && `bị bác:${row.rejected}`].filter(Boolean).join(', ');
            console.log(`${row.ok ? '✔' : '✘'} [${row.intent}] ${row.question} (${row.ms.toFixed(0)}ms${flags ? `; ${flags}` : ''})
    → ${row.answer.replace(/\n/g, ' ').slice(0, 200)}`);
        }
    }
    const ok = rows.filter((row) => row.ok).length;
    const planner = rows.filter((row) => row.plannerLlm).length;
    const explained = rows.filter((row) => row.explanationLlm).length;
    const rejected = rows.filter((row) => row.rejected).length;
    console.log(`
=== Tổng kết (có LLM thật, CHATBOT_LLM_REWRITE=${process.env.CHATBOT_LLM_REWRITE}) ===`);
    console.log(`Đúng ${ok}/${rows.length} (${pct(ok, rows.length)}).`);
    console.log(`Câu dùng planner LLM: ${planner}; câu dùng lời diễn đạt LLM: ${explained}; câu LLM bị lớp chặn bịa bác: ${rejected} (${pct(rejected, explained + rejected)} trong số lần LLM viết).`);
    console.log(`Thời gian xử lý (gồm gọi Groq, không gồm DB thật): p50 ${quantile(0.5).toFixed(0)}ms, p95 ${quantile(0.95).toFixed(0)}ms, chậm nhất ${sorted[sorted.length - 1].toFixed(0)}ms.`);
    process.exit(0);
}

module.exports = { runLlmEval };
