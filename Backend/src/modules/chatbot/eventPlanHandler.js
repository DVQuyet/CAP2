// Handler ý định plan_event (parser intents/planEvent.js): lên kế hoạch giỗ, mừng thọ, họp họ, tảo mộ, giỗ tổ.
// Tên, ngày, số người lấy từ gia phả của đúng dòng họ (đồ thị đã lọc theo quyền người xem, không có SĐT/email/địa chỉ);
// danh sách việc và ghi chú phong tục là gợi ý chung (eventPlanTimeline.js). Không ghi DB: chỉ gợi ý câu lệnh
// "Nhắc tôi ..." / "Tạo sự kiện ..." để luồng bản nháp sự kiện sẵn có (eventCommandService) dựng thẻ "Thêm vào lịch".
const relationshipEngine = require('./relationshipEngine');
const { anniversaryOf, nextAnniversarySolar } = require('./anniversaryDates');
const { extractDate } = require('./eventCommandService');
const { dateParts } = require('./chatbotFormat');
const { resolvePlanPerson } = require('./eventPlanPerson');
const { familyCircle } = require('./eventPlanFamily');
const plan = require('./eventPlanTimeline');
const { words } = require('./intents/accentMatch');

const INTENT = 'plan_event';
const CUSTOM_NOTE = 'Phong tục mỗi vùng, mỗi nhà một khác; danh sách trên là gợi ý chung để gia đình điều chỉnh.';
const HOST_CUSTOM = 'Theo lệ thường, người chủ trì giỗ là con trai trưởng; trưởng nam đã mất thì đích tôn (con trai trưởng của trưởng nam) đứng ra, nhiều nhà chia nhau luân phiên hoặc do con gái lo.';
const calendar = () => require('../calendar/calendar.controller');
const lunarToSolar = (day, month, year) => calendar().convertLunar2SolarDate(day, month, year, 0, 7);
const solarToLunar = (iso) => calendar().solarIsoToLunar(iso);
const isoOfParts = (parts) => `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
const quick = (text) => ({ type: 'quick_question', text });
const pad2 = (value) => String(value).padStart(2, '0');

function whenLine(eventIso, now) {
    const days = plan.daysBetween(plan.isoOf(now), eventIso);
    const left = days > 0 ? `, còn ${days} ngày` : days === 0 ? ', hôm nay' : '';
    return `${plan.formatIso(eventIso)} (${plan.weekdayOf(eventIso).toLocaleLowerCase('vi-VN')}${left})`;
}

function payload(answer, extra = {}) {
    return { success: true, intent: INTENT, answer, confidence: 0.84, source: 'database', ...extra };
}

// Lần giỗ thứ mấy, từ ngày mất trong gia phả.
function stageLine(person, eventIso) {
    const death = dateParts(person.death_date);
    if (!death || !eventIso) return null;
    const exact = !person.death_date_precision || person.death_date_precision === 'exact';
    const stage = exact
        ? plan.anniversaryStage({ deathLunarYear: solarToLunar(isoOfParts(death))?.year, eventLunarYear: solarToLunar(eventIso)?.year })
        : plan.anniversaryStage({ deathYear: death.year, eventYear: Number(eventIso.slice(0, 4)) });
    if (!stage) return null;
    if (stage.stage === 'first') return '- Đây là giỗ đầu (tiểu tường, tròn một năm mất): thường làm lớn hơn giỗ thường, mời đủ họ hàng.';
    if (stage.stage === 'second') return '- Đây là giỗ hết (đại tường, tròn hai năm; có nơi tính ba năm): sau lễ này gia đình thường làm lễ hết tang.';
    return `- ${stage.count ? `Lần giỗ thứ ${stage.count}: ` : ''}đã qua giỗ đầu và giỗ hết, nay là giỗ thường (cát kỵ).`;
}

function familyLines(person, circle) {
    const lines = [];
    if (circle.descendants) {
        const parts = circle.byDepth.map(([word, count]) => `${count} ${word}`).join(', ');
        lines.push(`- Con cháu theo gia phả: ${circle.descendants} người (${parts}), còn sống ${circle.livingDescendants}; tính cả dâu, rể còn sống là khoảng ${circle.guests} người, cần chừng ${plan.estimateTrays(circle.guests)} mâm (${plan.PEOPLE_PER_TRAY} người một mâm, chưa tính khách).`);
    } else {
        lines.push(`- Gia phả chưa ghi nhận con cháu của ${relationshipEngine.personName(person)}; số mâm tùy số khách gia đình mời.`);
    }
    if (circle.host?.kind === 'son') lines.push(`- Người chủ trì: theo gia phả, con trai trưởng là ${circle.host.name}. ${HOST_CUSTOM}`);
    else if (circle.host?.kind === 'grandson') lines.push(`- Người chủ trì: con trai trưởng ${circle.host.fatherName} đã mất; theo gia phả, đích tôn là ${circle.host.name}. ${HOST_CUSTOM}`);
    else lines.push(`- Người chủ trì: ${HOST_CUSTOM}`);
    return lines;
}

function deathPlan({ person, graph, message, now }) {
    const name = relationshipEngine.personName(person);
    const people = [{ id: person.id, name }];
    if (Number(person.is_living) === 1) {
        return payload(`${name} còn sống nên chưa có ngày giỗ. Bạn có muốn lên kế hoạch mừng thọ không?`, {
            people, subjectPerson: people[0], suggestions: [quick(`Lên kế hoạch mừng thọ ${name}`)],
        });
    }
    const anniversary = anniversaryOf(person);
    const profileIso = anniversary ? nextAnniversarySolar(anniversary, now) : null;
    const asked = profileIso ? null : extractDate(message, now, lunarToSolar);
    const eventIso = profileIso || asked?.isoDate || null;
    const circle = familyCircle(graph, person);
    const lines = [`Kế hoạch giỗ ${name}:`];
    if (profileIso) lines.push(`- Ngày giỗ: ${pad2(anniversary.day)}/${pad2(anniversary.month)} âm lịch; lần tới rơi vào ngày ${whenLine(profileIso, now)}.`);
    else if (eventIso) lines.push(`- Gia phả chưa ghi ngày giỗ; theo ngày bạn nêu: ${whenLine(eventIso, now)}.`);
    else lines.push(`- Gia phả chưa ghi ngày mất hoặc ngày giỗ của ${name}, nên chưa tính được ngày tổ chức. Bạn có thể bổ sung trong hồ sơ, hoặc hỏi lại kèm ngày (ví dụ "Lên kế hoạch giỗ ${name} ngày 15/3 âm lịch").`);
    const stage = stageLine(person, eventIso);
    if (stage) lines.push(stage);
    lines.push(...familyLines(person, circle));
    lines.push(eventIso ? 'Việc cần làm:' : 'Việc cần làm (tính lùi từ ngày tổ chức):');
    lines.push(...plan.timelineLines(plan.buildTimeline({ kind: 'death_anniversary', eventIso, now })));
    lines.push(CUSTOM_NOTE);
    const hostPeople = circle.host ? [{ id: circle.host.id, name: circle.host.name }] : [];
    return payload(lines.join('\n'), {
        people: [...people, ...hostPeople],
        subjectPerson: people[0],
        eventPlan: { kind: 'death_anniversary', date: eventIso, lunar: anniversary ? `${pad2(anniversary.day)}/${pad2(anniversary.month)}` : null },
        suggestions: [quick(`Nhắc tôi giỗ ${name} trước 7 ngày`), quick(`Con cháu của ${name} gồm những ai?`)],
    });
}

function longevityPlan({ person, message, now }) {
    const name = person ? relationshipEngine.personName(person) : null;
    if (person && Number(person.is_living) === 0) {
        return payload(`${name} đã mất. Bạn có muốn lên kế hoạch giỗ không?`, { people: [{ id: person.id, name }], suggestions: [quick(`Lên kế hoạch giỗ ${name}`)] });
    }
    const asked = extractDate(name ? message.replace(name, ' ') : message, now, lunarToSolar);
    const eventIso = asked?.isoDate || null;
    const title = name ? `mừng thọ ${name}` : 'mừng thọ';
    const lines = [`Kế hoạch ${title}:`];
    const birth = person ? dateParts(person.birth_date) : null;
    if (birth) {
        const year = eventIso ? Number(eventIso.slice(0, 4)) : now.getFullYear();
        lines.push(`- Theo năm sinh ${birth.year} trong gia phả, năm ${year} ${name} tròn ${year - birth.year} tuổi. Nhiều nơi mừng thọ ở tuổi 60, 70, 80, 90 (có nơi tính tuổi âm).`);
    }
    lines.push(eventIso ? `- Ngày tổ chức: ${whenLine(eventIso, now)}.` : '- Chưa có ngày tổ chức: nhiều gia đình mừng thọ dịp đầu xuân hoặc đúng ngày sinh. Bạn hỏi lại kèm ngày để có mốc cụ thể.');
    lines.push('Việc cần làm:', ...plan.timelineLines(plan.buildTimeline({ kind: 'longevity', eventIso, now })), CUSTOM_NOTE);
    const draft = `Tạo sự kiện ${title}${eventIso ? ` ngày ${plan.formatIso(eventIso)}` : ''}`;
    return payload(lines.join('\n'), {
        people: person ? [{ id: person.id, name }] : [],
        ...(person ? { subjectPerson: { id: person.id, name } } : {}),
        eventPlan: { kind: 'longevity', date: eventIso },
        suggestions: [quick(draft)],
    });
}

const YEAR_END = words('\\b(?:cuối năm|tháng chạp)\\b');

function clanPlan({ kind, label, message, now }) {
    const asked = extractDate(message, now, lunarToSolar);
    const eventIso = asked?.isoDate || null;
    const lines = [`Kế hoạch ${label}:`];
    const suggestions = [];
    if (eventIso) {
        lines.push(`- Ngày tổ chức: ${whenLine(eventIso, now)}.`);
    } else if (YEAR_END.test(message)) {
        const picks = plan.suggestYearEndDates({ now, lunarToSolar, solarToLunar });
        if (picks) {
            lines.push(`- Chưa chọn ngày. Họp cuối năm thường làm trước 23 tháng Chạp (${plan.formatIso(picks.limitIso)}); gợi ý chủ nhật: ${picks.dates.map(plan.formatIso).join(' hoặc ')}.`);
            picks.dates.forEach((iso) => suggestions.push(quick(`Lên kế hoạch ${label} ngày ${plan.formatIso(iso)}`)));
        }
    } else if (kind === 'clan_anniversary') {
        lines.push('- Chưa chọn ngày: giỗ tổ thường theo ngày giỗ của thủy tổ hoặc ngày dòng họ đã định.');
        suggestions.push(quick('Giỗ tổ là ngày nào?'));
    } else {
        lines.push(`- Chưa chọn ngày: bạn hỏi lại kèm ngày (ví dụ "Lên kế hoạch ${label} ngày 20/12") để có mốc cụ thể.`);
    }
    lines.push(eventIso ? 'Việc cần làm:' : 'Việc cần làm (tính lùi từ ngày tổ chức):');
    lines.push(...plan.timelineLines(plan.buildTimeline({ kind, eventIso, now })), CUSTOM_NOTE);
    suggestions.push(quick(`Tạo sự kiện ${label}${eventIso ? ` ngày ${plan.formatIso(eventIso)}` : ''}`));
    return payload(lines.join('\n'), { people: [], eventPlan: { kind, date: eventIso }, suggestions });
}

async function handlePlanEvent({ clanId, currentMemberId, message, parsed, turn }) {
    const { kind, who, label } = parsed.entities || {};
    const now = new Date();
    if (kind !== 'death_anniversary' && kind !== 'longevity') return clanPlan({ kind, label, message, now });
    if (!who && kind === 'death_anniversary') {
        return payload('Bạn muốn lên kế hoạch giỗ của ai? Ví dụ: "Lên kế hoạch giỗ ông nội" hoặc ghi họ tên người đã mất.', { confidence: 0.5, needsClarification: true, people: [] });
    }
    let person = null;
    if (who) {
        const found = await resolvePlanPerson({ clanId, currentMemberId, who, label, turn });
        if (found.reply) return found.reply;
        const graph = await relationshipEngine.loadClanGraph(clanId);
        person = { ...found.person, ...(graph.people.get(Number(found.person.id)) || {}) };
        if (kind === 'death_anniversary') return deathPlan({ person, graph, message, now });
    }
    return longevityPlan({ person, message, now });
}

module.exports = { handlePlanEvent };
