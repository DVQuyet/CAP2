const { pattern } = require('./text/pattern');
const { sentenceMode } = require('./text/vietnameseText');
const { buildClarification } = require('./clarificationService');

const FOLLOW_UP = pattern('^(?:còn )?con (?:{eldest}|(?<last>út|nhỏ nhất|bé nhất)) (?:tên (?:là )?gì|là ai)\\s*[?.!]*$');
const FIRST_OR_IN_LAW = pattern('^con đầu của (?<owner>.+?) {ask:who}\\s*[?.!]*$');
const SHORT_FIRST_OR_IN_LAW = pattern('^con đầu của (?<owner>{title} [\\p{L}]+)\\s*[?.!]*$');
const AMBIGUOUS_FOLLOW_UP = pattern('^con đầu (?:tên (?:là )?gì|là ai)\\s*[?.!]*$');
const BIRTH = pattern('^con đầu của (?<owner>.+?) sinh (?:(?<year>năm)|ngày) nào\\s*[?.!]*$');

function childFollowUp(message, subject) {
    const found = FOLLOW_UP.match(message);
    if (!found || !subject?.id || !subject.name) return null;
    if (AMBIGUOUS_FOLLOW_UP.match(message)?.plainMatch) return { message, kind: 'child' };
    const rank = found.groups.last ? 'út' : 'cả';
    return { message: `Con ${rank} của ${subject.name} là ai?`, kind: 'child', subject };
}

// Không để parser quan hệ chọn luôn "con dâu" trước khi xét "con đầu".
function clarifyChild(message, subject) {
    const base = { success: true, intent: 'list_children', confidence: 0.4, needsClarification: true };
    const followUp = FOLLOW_UP.match(message);
    if (followUp && !subject?.name) return { ...base, answer: `Bạn muốn hỏi con ${followUp.groups.last ? 'út' : 'lớn'} của ai?` };
    if (sentenceMode(message) !== 'plain') return null;
    const birth = BIRTH.match(message);
    const owner = followUp ? subject.name : (birth || FIRST_OR_IN_LAW.match(message) || SHORT_FIRST_OR_IN_LAW.match(message))?.groups.owner;
    if (!owner) return null;
    const tail = birth ? (birth.groups.year ? 'sinh năm nào' : 'sinh ngày nào') : 'là ai';
    const question = 'Bạn muốn hỏi con đầu hay con dâu?';
    const options = [{ id: 1, label: 'Con đầu' }, { id: 2, label: 'Con dâu' }];
    return {
        ...base,
        answer: `${question} 1. Con đầu (con cả). 2. Con dâu (vợ của con trai).`,
        clarification: buildClarification({ kind: 'ambiguous_term', question, options }),
        suggestions: ['Con cả', 'Con dâu'].map((kin) => ({ type: 'quick_question', text: `${kin} của ${owner} ${tail}?` })),
    };
}

module.exports = { childFollowUp, clarifyChild };
