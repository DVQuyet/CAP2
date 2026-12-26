// Chi/nhánh theo cột "chi" trong hồ sơ thành viên (intents/branch.js). Chỉ tính người mà người hỏi thấy trên cây; chưa ghi thì
// nói chưa ghi, không suy chi từ quan hệ (mỗi họ chia chi một cách khác nhau).
const relationshipEngine = require('./relationshipEngine');
const { loadVisiblePeople } = require('./visiblePeople');
const { listText } = require('./peopleListText');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');

const MAX_BRANCHES = 12;
const branchOf = (person) => String(person?.branch || '').trim();
const titled = (branch) => (/^(?:chi|nhánh|phái)(?:\s|$)/iu.test(branch) ? branch : `chi ${branch}`);

function branchCounts(people) {
    const counts = new Map();
    people.map(branchOf).filter(Boolean).forEach((branch) => counts.set(branch, (counts.get(branch) || 0) + 1));
    return [...counts].sort((a, b) => a[0].localeCompare(b[0], 'vi', { numeric: true }));
}

function describeBranches(people) {
    const counts = branchCounts(people);
    if (!counts.length) return 'Gia phả chưa ghi chi/nhánh của ai nên tôi chưa biết dòng họ có những chi nào.';
    const shown = counts.slice(0, MAX_BRANCHES).map(([branch, count]) => `${titled(branch)} (${count} người)`).join(', ');
    const more = counts.length > MAX_BRANCHES ? ` và ${counts.length - MAX_BRANCHES} chi khác` : '';
    return `Gia phả ghi ${counts.length} chi/nhánh: ${shown}${more}.`;
}

function describeMembers(people, asked, living) {
    const key = asked.toLocaleLowerCase('vi');
    const matched = people.filter((person) => branchOf(person).toLocaleLowerCase('vi').replace(/^(?:chi|nhánh|phái)\s+/u, '') === key);
    if (!matched.length) return { answer: `Gia phả chưa ghi ai thuộc chi ${asked}.`, people: [] };
    if (living) {
        const alive = matched.filter((person) => Number(person.is_living) === 1);
        return { answer: alive.length ? `Chi ${asked} có ${alive.length} người còn sống: ${listText(alive)}.` : `Gia phả chưa ghi ai còn sống trong chi ${asked}.`, people: alive };
    }
    return { answer: `Chi ${asked} có ${matched.length} người: ${listText(matched)}.`, people: matched };
}

async function handleBranch(ctx) {
    const { parsed, clanId, currentMemberId } = ctx;
    const reply = (answer, people = []) => ({ success: true, intent: parsed.intent, answer, confidence: parsed.confidence, people: peopleRefs(people) });
    const { mode, person: side } = parsed.entities;
    if (mode === 'leader') return reply('Gia phả hiện chưa có mục ghi trưởng chi nên tôi chưa trả lời được. Bạn có thể hỏi "Dòng họ có những chi nào?" hoặc "Tôi thuộc chi nào?".');
    if (mode === 'list') return reply(describeBranches(await loadVisiblePeople(clanId)));
    if (mode === 'members') {
        const { answer, people } = describeMembers(await loadVisiblePeople(clanId), parsed.entities.branch, parsed.entities.living);
        return reply(answer, people);
    }
    const { person, payload } = await loadAskedPerson(ctx, side);
    if (!person) return payload;
    const who = Number(person.id) === Number(currentMemberId) ? 'bạn' : relationshipEngine.personName(person);
    const branch = branchOf(person);
    if (branch) return reply(`Theo gia phả, ${who} thuộc ${titled(branch)}.`, [person]);
    return reply(`Gia phả chưa ghi chi/nhánh của ${who}. Người quản lý dòng họ có thể bổ sung trong hồ sơ thành viên.`, [person]);
}

module.exports = { handleBranch };
