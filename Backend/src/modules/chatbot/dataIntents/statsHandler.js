// Đếm người, đời, chi, nam nữ, còn sống, người cao tuổi nhất của cả dòng họ.
const { loadVisiblePeople, generationStats, branchCount: countBranches, extremeLiving } = require('../visiblePeople');
const { formatDateVN } = require('../chatbotFormat');

async function handleStatsIntent({ clanId, message, parsed, context, planner }) {
    // Đếm trên những người mà người hỏi được thấy (không tính hồ sơ lưu trữ, không lộ người bị ẩn theo quyền).
    const visiblePeople = await loadVisiblePeople(clanId);
    const stats = generationStats(visiblePeople);
    const resolvedData = { type: 'statistics', data: stats };
    const total = stats.reduce((sum, row) => sum + Number(row.count || 0), 0);
    const metric = parsed?.entities?.metric || 'member_count';
    const requestedGeneration = Number(parsed?.entities?.generation);
    const generationRow = Number.isFinite(requestedGeneration) && requestedGeneration > 0
        ? stats.find((row) => Number(row.generation) === requestedGeneration)
        : null;
    let answer = Number.isFinite(requestedGeneration) && requestedGeneration > 0
        ? `Đời thứ ${requestedGeneration} hiện có ${Number(generationRow?.count || 0)} thành viên trong gia phả.`
        : `Gia phả hiện có ${total} thành viên trong các đời đã ghi nhận.`;

    if (metric === 'generation_count' && !(Number.isFinite(requestedGeneration) && requestedGeneration > 0)) {
        const generationCount = stats.filter((row) => row.generation !== null && row.generation !== undefined).length;
        answer = generationCount
            ? `Gia phả hiện có ${generationCount} đời đã ghi nhận.`
            : 'Gia phả hiện chưa có dữ liệu đời/thế hệ.';
    } else if (metric === 'largest_generation') {
        const rows = stats.filter((row) => row.generation !== null && row.generation !== undefined);
        const max = Math.max(0, ...rows.map((row) => Number(row.count || 0)));
        const top = rows.filter((row) => Number(row.count || 0) === max);
        answer = top.length && max > 0
            ? `Đời thứ ${top.map((row) => row.generation).join(', ')} đông nhất với ${max} thành viên.`
            : 'Gia phả hiện chưa có dữ liệu đời/thế hệ.';
    } else if (metric === 'branch_count') {
        const branchCount = countBranches(visiblePeople);
        answer = branchCount
            ? `Gia phả hiện có ${branchCount} chi/nhánh đã ghi nhận.`
            : 'Gia phả hiện chưa có dữ liệu chi/nhánh.';
        resolvedData.branches = branchCount;
    } else if (metric === 'gender_count') {
        const male = stats.reduce((sum, row) => sum + Number(row.male_count || 0), 0);
        const female = stats.reduce((sum, row) => sum + Number(row.female_count || 0), 0);
        const unknown = total - male - female;
        answer = `Gia phả hiện có ${male} nam và ${female} nữ${unknown > 0 ? `, ${unknown} người chưa ghi giới tính` : ''}.`;
    } else if (metric === 'living_count' || metric === 'deceased_count') {
        const living = stats.reduce((sum, row) => sum + Number(row.living_count || 0), 0);
        answer = metric === 'living_count'
            ? `Gia phả hiện ghi nhận ${living} thành viên còn sống.`
            : `Gia phả hiện ghi nhận ${total - living} thành viên đã mất.`;
    } else if (metric === 'oldest_living' || metric === 'youngest_living') {
        const found = extremeLiving(visiblePeople, metric === 'oldest_living' ? 'oldest' : 'youngest');
        const person = found ? { id: found.id, display_name: found.display_name, birth_date: found.birth_date, generation: found.generation } : null;
        const label = metric === 'oldest_living' ? 'lớn tuổi nhất' : 'nhỏ tuổi nhất';
        answer = person
            ? `Thành viên còn sống ${label} có ghi ngày sinh là ${person.display_name} (sinh ${formatDateVN(person.birth_date)}${person.generation ? `, đời thứ ${person.generation}` : ''}).`
            : 'Gia phả chưa có đủ dữ liệu ngày sinh để xác định.';
        resolvedData.person = person || null;
    }

    return {
        success: true,
        intent: parsed.intent,
        answer,
        confidence: stats.length ? (parsed.confidence || 0.8) : 0.4,
        source: 'database',
        planner,
        resolvedData,
        ai: { plannerUsed: planner?.source === 'llm_planner' && planner.accepted, explanationUsed: false },
    };
}

module.exports = { handleStatsIntent };
