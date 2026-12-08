// Chọn nghĩa cho từ khác nghĩa theo vùng (L12): vùng dòng họ ghi rõ trong genealogy_policy trước,
// rồi lựa chọn đã nhớ theo tài khoản (bảng chatbot_preferences của L10). Chưa có thì trả null để controller hỏi lại.
const { senseForRegion, kinOrderInterpForRegion, regionalWordOf, regionalReadingNote } = require('./text/lexicon/regionalSenses');
const { getAccountPreference, setAccountPreference, rememberClarificationChoice } = require('./conversationMemoryService');
const { defaultClanRegionRepository } = require('./clanRegionRepository');
const { getKinOrderContext } = require('./kinshipBirthOrder');

const KIN_ORDER_PREFERENCE = 'kin_order_interp';
const termPreferenceKey = (word) => `regional_term:${word}`;
let repository = defaultClanRegionRepository;

function setClanRegionRepository(next) {
    repository = next || defaultClanRegionRepository;
}

// Nghĩa của nhóm từ mơ hồ ["mợ", "mẹ"] theo vùng dòng họ hoặc lựa chọn cũ của tài khoản; null nếu chưa biết.
async function regionalTermChoice({ clanId, accountId, terms }) {
    const word = regionalWordOf(terms);
    if (!word) return null;
    // "mợ ba", "mợ út": có thứ bậc thì chỉ là vợ của cậu, không phải cách gọi mẹ.
    if (getKinOrderContext()?.order?.kin === word) return word;
    const byRegion = senseForRegion(word, await repository.explicitRegion(clanId));
    if (byRegion) return byRegion;
    const saved = await getAccountPreference(accountId, termPreferenceKey(word));
    return saved && terms.includes(saved) ? saved : null;
}

// Người dùng vừa chọn một cách hiểu ở câu hỏi lại: nhớ trong hội thoại, và theo tài khoản nếu là từ theo vùng.
async function rememberTermChoice(turn, termsKey, term) {
    rememberClarificationChoice(turn.memorySessionId, termsKey, term);
    const word = regionalWordOf(String(termsKey || '').replace(/^ambiguous_term:/, '').split('|'));
    if (word) await setAccountPreference(turn.accountId, termPreferenceKey(word), term);
}

// Cách đếm thứ bậc ("chú năm"): theo vùng dòng họ, rồi lựa chọn đã lưu của tài khoản. 'south' | 'north' | null.
async function regionalKinOrderInterp(clanId, accountId) {
    const byRegion = kinOrderInterpForRegion(await repository.explicitRegion(clanId));
    if (byRegion) return byRegion;
    const value = await getAccountPreference(accountId, KIN_ORDER_PREFERENCE);
    return value === 'south' || value === 'north' ? value : null;
}

module.exports = {
    KIN_ORDER_PREFERENCE,
    termPreferenceKey,
    setClanRegionRepository,
    regionalTermChoice,
    rememberTermChoice,
    regionalKinOrderInterp,
    regionalReadingNote,
};
