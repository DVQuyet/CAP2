// Câu trả lời cho "cha/mẹ của X là ai". Chỉ khẳng định quan hệ cha mẹ khi gia phả ghi đúng quan hệ đó.
// Khi hồ sơ chỉ ghi một bên, vợ/chồng của bên đã ghi KHÔNG được coi là cha/mẹ còn lại (người đó có thể là
// vợ/chồng khác, hoặc quan hệ thật đang bị ẩn theo quyền): chỉ nêu ra như dữ kiện để người hỏi tự đối chiếu.
const relationshipEngine = require('./relationshipEngine');

const PARENT_LABEL = { mother: 'mẹ', father: 'bố/cha', both: 'cha mẹ' };
const names = (people) => people.map((person) => relationshipEngine.personName(person)).filter(Boolean).join(', ');

function knownParentHint(parentResult, subject) {
    const known = parentResult.knownParent;
    const spouses = parentResult.knownParentSpouses || [];
    if (!known || !spouses.length) return '';
    const role = parentResult.knownParentRole === 'father' ? 'Cha' : 'Mẹ';
    const spouseWord = parentResult.knownParentRole === 'father' ? 'vợ' : 'chồng';
    return ` ${role} của ${subject} là ${relationshipEngine.personName(known)}; gia phả ghi ${spouseWord} của ${relationshipEngine.personName(known)} là ${names(spouses)}, nhưng chưa có dữ liệu xác nhận người này là ${PARENT_LABEL[parentResult.missingRole]} của ${subject}.`;
}

function buildParentAnswer({ parentType, parentResult, subject }) {
    const { parents } = parentResult;
    const people = [];
    if (parentType !== 'mother' && parents.father) people.push(parents.father);
    if (parentType !== 'father' && parents.mother) people.push(parents.mother);
    const label = PARENT_LABEL[parentType] || PARENT_LABEL.both;
    const answer = people.length
        ? `Theo dữ liệu gia phả hiện tại, ${label} của ${subject} là: ${names(people)}.`
        : `Theo dữ liệu gia phả hiện tại, tôi chưa thấy dữ liệu ${label} của ${subject}.${knownParentHint(parentResult, subject)}`;
    return { answer, people };
}

module.exports = { buildParentAnswer };
