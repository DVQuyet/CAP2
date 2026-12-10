// "ba toi sinh nam nao": ở nhánh thông tin người, hai cách đọc ("cha" / "bà") ra người khác nhau thì hỏi lại.
// Câu hỏi lại đi dạng "cách gọi" (ambiguous_term) để controller lưu câu chờ: mỗi lựa chọn mang sẵn câu hỏi có dấu
// cùng trường thông tin ("Cha của tôi sinh năm nào?"), nên chọn "1" hay "cha" ở lượt sau trả lời đúng câu gốc.
// Không đọc DB; chosenTermFor đọc lựa chọn đã nhớ trong hội thoại.
const { buildClarification } = require('./clarificationService');
const { termsKey, rememberedTerm } = require('./clarificationFlow');

const capitalizeFirst = (text) => text.charAt(0).toLocaleUpperCase('vi-VN') + text.slice(1);

// Câu hỏi có dấu cho từng trường của parsePersonInfo; "của tôi" để collapseSelfOf gộp như "Bố của tôi".
const FIELD_QUESTIONS = {
    birth_info: (who) => `${who} sinh năm nào?`,
    death_info: (who) => `${who} mất năm nào?`,
    alive_info: (who) => `${who} còn sống không?`,
    age_info: (who) => `${who} bao nhiêu tuổi?`,
    hometown_info: (who) => `${who} quê ở đâu?`,
    address_info: (who) => `${who} sống ở đâu?`,
    contact_info: (who) => `Số điện thoại của ${who.toLocaleLowerCase('vi-VN')} là gì?`,
    bio_info: (who) => `Tiểu sử của ${who.toLocaleLowerCase('vi-VN')}`,
};

function infoQuestion(term, subtype) {
    const who = capitalizeFirst(`${term} của tôi`);
    const build = FIELD_QUESTIONS[subtype];
    return build ? build(who) : `Thông tin về ${who.toLocaleLowerCase('vi-VN')}`;
}

// expression: kết quả pickRelationshipReading có clarification và choices [{ term, names }].
function readingChoicePayload(expression, { intent, subtype }) {
    const base = { ...expression.clarification, intent };
    const choices = Array.isArray(expression.choices) ? expression.choices : [];
    if (choices.length < 2) return base;
    const terms = choices.map((choice) => choice.term);
    return {
        ...base,
        suggestions: terms.map((term) => ({ type: 'quick_question', text: infoQuestion(term, subtype) })),
        clarification: buildClarification({
            kind: 'ambiguous_term',
            question: 'Bạn muốn hỏi xưng hô nào?',
            options: choices.map((choice, index) => ({ id: index + 1, label: capitalizeFirst(choice.term), hint: choice.names.join(', ') || null })),
        }),
        clarificationTerms: terms,
        clarificationTermsKey: termsKey(terms),
    };
}

// Cách đọc đã chọn trong hội thoại của lượt này (không có lượt thì không nhớ gì).
const chosenTermFor = (turn) => (terms) => (turn?.memorySessionId ? rememberedTerm(turn.memorySessionId, terms) : null);

module.exports = { infoQuestion, readingChoicePayload, chosenTermFor };
