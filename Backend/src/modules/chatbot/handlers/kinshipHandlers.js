const { capitalizeFirst } = require('../chatbotFormat');
const { rememberedTerm, regionalTermChoice, regionalReadingNote, termsKey } = require('../clarificationFlow');
const { buildClarification } = require('../clarificationService');
const { needsCurrentPersonAnswer } = require('../dataIntentHandlers');
const { labelWithOrder } = require('../kinshipBirthOrder');
const relationshipEngine = require('../relationshipEngine');

async function handleFindByKinship({ clanId, currentMemberId, parsed, memorySessionId = null, accountId = null }) {
    if (!currentMemberId) {
        return { success: true, intent: parsed.intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    }
    const entities = parsed.entities || {};
    let term = entities.kinshipTerm;
    let found;
    let readingNote = null; // "mợ" chưa rõ vùng, chỉ một nghĩa có người: nói rõ cách hiểu (L12)
    // Giữ kết quả từng cách đọc để không phải duyệt lại đồ thị khi đã chọn được nghĩa.
    const rememberedTermChoice = Array.isArray(entities.ambiguousTerms) ? rememberedTerm(memorySessionId, entities.ambiguousTerms) || await regionalTermChoice({ clanId, accountId, terms: entities.ambiguousTerms }) : null;
    if (rememberedTermChoice) term = rememberedTermChoice; // đã chọn trong hội thoại, theo vùng dòng họ hoặc theo tài khoản (từ như "mợ"): không hỏi lại
    if (!rememberedTermChoice && Array.isArray(entities.ambiguousTerms) && entities.ambiguousTerms.length > 1) {
        const options = entities.ambiguousTerms;
        const lookups = [];
        for (const option of options) {
            const people = await relationshipEngine.findPeopleByKinshipTerm(currentMemberId, option, { clanId });
            lookups.push({ option, people });
        }
        found = lookups[0].people;
        const withPeople = lookups.filter((item) => item.people.length);
        const sameIds = (item) => item.people.map((match) => Number(match.person?.id ?? match.id)).sort().join(',');
        const allSame = withPeople.length > 1 && withPeople.every((item) => sameIds(item) === sameIds(withPeople[0]));
        if (withPeople.length === 1 || allSame) {
            ({ option: term, people: found } = withPeople[0]);
            readingNote = allSame ? null : regionalReadingNote(options, term);
        } else if (withPeople.length > 1) {
            const labelOf = (option) => (option === 'cụ' ? 'cụ (cố)' : option === 'cụ bà' ? 'cụ bà (bà cố)' : option);
            const described = withPeople.map((item) => `"${labelOf(item.option)}" (${item.people.map((match) => match.name).join(', ')})`);
            return {
                success: true,
                intent: parsed.intent,
                answer: `Bạn muốn hỏi ${described.join(' hay ')} của bạn? ${entities.ambiguityNote || 'Gõ có dấu giúp tôi hiểu chính xác hơn.'}`,
                confidence: 0.5,
                needsClarification: true,
                suggestions: withPeople.map((item) => ({ type: 'quick_question', text: `${capitalizeFirst(item.option)} của tôi là ai?` })),
                clarification: buildClarification({
                    kind: 'ambiguous_term',
                    question: 'Bạn muốn hỏi xưng hô nào?',
                    options: withPeople.map((item, index) => ({ id: index + 1, label: capitalizeFirst(labelOf(item.option)), hint: item.people.map((match) => match.name).join(', ') || null })),
                }),
                clarificationTerms: withPeople.map((item) => item.option),
                clarificationTermsKey: termsKey(options),
            };
        }
    }
    found ??= await relationshipEngine.findPeopleByKinshipTerm(currentMemberId, term, { clanId });
    return formatKinshipMatches({ parsed, term, termText: labelWithOrder(term), found, readingNote });
}

function formatKinshipMatches({ parsed, term, termText, found, readingNote }) {
    const { entities } = parsed;
    // "chú ruột", "con ruột", "em ruột": chỉ giữ người cùng huyết thống, bỏ nhánh họ, con nuôi, anh em khác cha/mẹ.
    const matches = entities.strict
        ? found.filter((item) => item.kind === 'blood' && !/ họ$/u.test(String(item.label).replace(/\s*\(.*?\)\s*/g, ' ').trim())
            && (item.category !== 'sibling' || item.siblingKind === 'full'))
        : found;
    const countScope = entities.count && term === 'cháu'
        ? ' Tôi tính cả cháu nội, cháu ngoại, cháu bên anh chị em và cháu họ.' : '';
    if (!matches.length) {
        return {
            success: true, intent: parsed.intent,
            answer: entities.count
                ? `Theo dữ liệu gia phả hiện tại, chưa ghi nhận ${termText} nào của bạn.${countScope}`
                : `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy ${termText} của bạn.`,
            confidence: 0.5, people: [],
        };
    }
    // Nhóm theo nhãn để không lẫn ruột với họ ("chú: …; chú họ: …").
    const groups = new Map();
    for (const match of matches) {
        const label = String(match.label).replace(/\s*\(.*?\)\s*/g, ' ').trim();
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(match);
    }
    const names = (items) => items.map((item) => item.name).join(', ');
    const grouped = () => [...groups].map(([label, items]) => `${label}: ${names(items)}`).join('; ');
    let answer;
    if (entities.count) {
        const list = groups.size === 1 && !countScope ? names(matches) : grouped();
        answer = `Theo dữ liệu gia phả hiện tại, bạn có ${matches.length} ${termText}${countScope ? ' — ' : ': '}${list}.${countScope}`;
    } else if (groups.size === 1) {
        const [label, items] = [...groups][0];
        answer = label === term
            ? `Theo dữ liệu gia phả hiện tại, ${termText} của bạn là: ${names(items)}.`
            : `Theo dữ liệu gia phả hiện tại, ${termText} của bạn (${label}) là: ${names(items)}.`;
    } else {
        answer = `Theo dữ liệu gia phả hiện tại, ${termText} của bạn gồm — ${grouped()}.`;
    }
    const uncertain = matches.filter((item) => item.uncertain);
    if (uncertain.length) answer += ` Với ${names(uncertain)}, gia phả chưa đủ thông tin thứ bậc nên cách xưng hô có thể khác.`;

    return {
        success: true,
        intent: parsed.intent,
        answer: readingNote ? `${readingNote} ${answer}` : answer,
        confidence: parsed.confidence || 0.88,
        people: matches.map((item) => ({ id: item.id, name: item.name, relationshipLabel: item.label })),
    };
}

// "Ai quan hệ gần nhất với tôi": cha mẹ, vợ/chồng, con, anh chị em ruột của người hỏi.
async function handleNearestRelatives({ clanId, currentMemberId, parsed }) {
    if (!currentMemberId) {
        return { success: true, intent: parsed.intent, answer: needsCurrentPersonAnswer(), confidence: 0.2, needsPersonSelection: true };
    }
    const groups = [];
    for (const key of ['cha', 'mẹ', 'vợ', 'chồng', 'con', 'anh chị em']) {
        const found = await relationshipEngine.findPeopleByKinshipTerm(currentMemberId, key, { clanId });
        const names = found.filter((item) => !item.label || !/họ/.test(String(item.label))).map((item) => ({ id: item.id, name: item.name }));
        if (names.length) groups.push({ key, names });
    }
    if (!groups.length) {
        return { success: true, intent: parsed.intent, answer: 'Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy người thân gần của bạn (cha mẹ, vợ/chồng, con, anh chị em).', confidence: 0.5, people: [] };
    }
    return {
        success: true,
        intent: parsed.intent,
        answer: `Theo dữ liệu gia phả hiện tại, những người có quan hệ gần nhất với bạn — ${groups.map((group) => `${group.key}: ${group.names.map((item) => item.name).join(', ')}`).join('; ')}.`,
        confidence: parsed.confidence || 0.8,
        people: groups.flatMap((group) => group.names),
    };
}

module.exports = { handleFindByKinship, handleNearestRelatives };
