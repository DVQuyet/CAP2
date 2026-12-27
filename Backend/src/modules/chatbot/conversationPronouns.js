// Đại từ trong hội thoại nối tiếp (L13): "ông ấy", "bà ấy", "cụ ấy", "anh ấy", "chị ấy", "người đó", "của họ"...
// Mẫu viết có dấu qua text/pattern: câu có dấu khớp mức 1-2 nên "ba ấy" (cha) khác "bà ấy", "cô ấy" khác "cố ấy";
// câu không dấu ("ba ay", "co ay") khớp mức 3 và mang mọi cách đọc, người được nhắc chỉ cần hợp một cách đọc.
// Người vừa nhắc không hợp giới tính / đời với đại từ thì trả { clarify } để hỏi lại, không đoán. Hàm thuần.
const { pattern } = require('./text/pattern');
const { sentenceMode } = require('./text/vietnameseText');

const MALE = 1, FEMALE = 2;
const MALE_TITLE = '(?:chú|cậu|dượng|bác trai)', FEMALE_TITLE = '(?:cô|dì|thím|mợ|bác gái)';
const DEMONSTRATIVE = '(?:ấy|đó|này|kia)';
const SHORT_DEMONSTRATIVE = '(?:ấy|đó)';
const RECENT = '(?:vừa rồi|vừa nãy|vừa nhắc(?: tới| đến)?|vừa nói(?: tới| đến)?|lúc nãy|hồi nãy)';
const MAX_OPTIONS = 5;
const KIN_ONLY = pattern('^{kin}$');
// Cách nói gộp của miền Nam: "ổng" (ông ấy), "bả" (bà ấy). Khớp đúng chữ có dấu, và "bả" phải đứng ngay trước phần hỏi hay
// ở cuối câu: "bả Lan", "bả nội" là gõ sai thanh của "bà".
const PREDICATE = '(?=\\s+(?:sinh|mất|tên|là|còn|có|bao|mấy|quê|ở|năm|thọ|đã|làm|gọi|kêu|lấy|cưới|đời)(?![\\p{L}\\p{M}])|\\s*[?.!,]|\\s*$)';
const exactWord = (source) => {
    const form = new RegExp(`(?<![\\p{L}\\p{M}])${source}(?![\\p{L}\\p{M}])`, 'iu');
    return { match: (text) => { const found = form.exec(text); return found && { start: found.index, end: found.index + found[0].length }; } };
};
const CONTRACTED = [
    { gender: 'male', label: 'ông', matcher: exactWord('ổng') },
    { gender: 'female', label: 'bà', matcher: exactWord(`bả${PREDICATE}`) },
];
const CHILD_NOUN = '(?:bé|(?:đứa )?con|cháu)';
// Đếm con theo từng hồ sơ. Giữ cả cụm “hai bác đó” để khi chọn không còn sót chữ “hai”.
const CHILD_COUNT = '(?= (?:có|sinh|đẻ) .*\\bcon\\b)';
const COUPLE = '^(?:(?:hai|2) (?:người|cụ|bác)|(?:(?:hai|2) )?(?:ông bà|vợ chồng|cô chú))(?: (?:ông|bà|anh|chị|cô|chú|cậu|bác))? (?:đó|ấy|này|kia|nó|họ)';
const coupleMatcher = pattern(COUPLE + CHILD_COUNT);
const PRONOUNS = [
    ...['nội', 'ngoại'].map((side) => ({
        source: `^(?:(?:hai|2) )?ông bà ${side} ${DEMONSTRATIVE}${CHILD_COUNT}`,
        pair: true, gender: null, label: `ông bà ${side}`,
        previousQuestion: pattern(`^ông bà ${side} (?:của|{self})\\b`),
    })),
    ...['nội', 'ngoại'].flatMap((side) => ['ông', 'bà'].map((title) => ({
        source: `${title} ${side} (?:${DEMONSTRATIVE}|${RECENT})`,
        gender: title === 'ông' ? 'male' : 'female',
        label: `${title} ${side}`,
        previousQuestion: pattern(`^(?:${title}|ông bà) ${side} (?:của|{self})\\b`),
    }))),
    { source: `ông ${DEMONSTRATIVE}`, gender: 'male', label: 'ông' },
    { source: `anh ${DEMONSTRATIVE}`, gender: 'male', younger: true, label: 'nam' },
    { source: `${MALE_TITLE} ${DEMONSTRATIVE}`, gender: 'male', label: 'nam' },
    { source: `ba ${SHORT_DEMONSTRATIVE}`, gender: 'male', label: 'ba (cha)' },
    { source: `bà ${DEMONSTRATIVE}`, gender: 'female', label: 'bà' },
    { source: `chị ${DEMONSTRATIVE}`, gender: 'female', younger: true, label: 'nữ' },
    { source: `${FEMALE_TITLE} ${DEMONSTRATIVE}`, gender: 'female', label: 'nữ' },
    { source: `cố ${SHORT_DEMONSTRATIVE}`, gender: null, elder: 3, label: 'cố' },
    { source: `cụ ${DEMONSTRATIVE}`, gender: null, elder: 2, label: 'cụ' },
    { source: `bác ${DEMONSTRATIVE}`, gender: null, label: 'người' },
    { source: `(?:em|người) (?:ấy|đó|này)`, gender: null, label: 'người' },
    { source: `(?:đứa|đứa bé|đứa con|cháu) ${DEMONSTRATIVE}`, gender: null, younger: true, label: 'người' },
    { source: `(?:thằng(?: bé)?|cậu bé|${CHILD_NOUN} trai) ${DEMONSTRATIVE}`, gender: 'male', younger: true, child: true, label: 'nam' },
    { source: `(?:con bé|cô bé|${CHILD_NOUN} gái) ${DEMONSTRATIVE}`, gender: 'female', younger: true, child: true, label: 'nữ' },
    // "Nó sinh năm nào?", "Vợ nó tên gì?": chỉ đầu câu hoặc ngay sau một cách gọi họ hàng.
    { source: `(?:(?<=^)|(?<=(?:vợ|chồng|con|bố|cha|mẹ|anh|chị|em|của|trai|gái) ))nó`, gender: null, younger: true, label: 'người' },
    // Người vừa được trả lời, không phải người được hỏi tới ("Con của X là ai?" -> "Người vừa rồi sinh năm nào?").
    { source: `(?:người kia|(?:người|bác) ${RECENT})`, gender: null, recent: true, label: 'người' },
    { source: `(?:ông|anh|${MALE_TITLE}) ${RECENT}`, gender: 'male', recent: true, label: 'nam' },
    { source: `(?:bà|chị|${FEMALE_TITLE}) ${RECENT}`, gender: 'female', recent: true, label: 'nữ' },
    // "họ" chỉ là đại từ sau "của" và trước phần hỏi; "họ Đinh" là dòng họ.
    { source: `(?<=của )họ(?= là\\b| tên\\b| sinh\\b| ở\\b| có\\b|\\s*[?.,!]|\\s*$)`, gender: null, label: 'họ' },
].map((entry) => ({ ...entry, matcher: pattern(`\\b${entry.source}\\b`) })).concat(CONTRACTED, { matcher: coupleMatcher, pair: true, gender: null, label: 'hai người' });

// { text, start, end, gender, readings } hoặc null. readings: mọi cách đọc khớp cùng chỗ (câu không dấu có thể nhiều).
function findPronoun(message) {
    const text = String(message || '').normalize('NFC');
    let best = null;
    const readings = [];
    for (const entry of PRONOUNS) {
        const found = entry.matcher.match(text);
        if (!found) continue;
        if (!best || found.start < best.start) {
            best = found;
            readings.length = 0;
        }
        if (found.start === best.start && found.end === best.end) readings.push(entry);
    }
    if (!best) return null;
    return { text: text.slice(best.start, best.end), start: best.start, end: best.end, gender: readings[0].gender, readings };
}

function genderFits(profile, gender) {
    if (!gender || !profile) return true;
    const value = Number(profile.gender);
    if (!value) return true;
    return gender === 'male' ? value === MALE : value === FEMALE;
}

function generationFits(profile, elder, self) {
    if (!elder) return true;
    const own = Number(profile?.generation);
    const mine = Number(self?.generation);
    if (!own || !mine) return true;
    return mine - own >= elder;
}

function fits(profile, readings, self) {
    return readings.some((reading) => genderFits(profile, reading.gender) && generationFits(profile, reading.elder, self));
}

// “Bác của Lâm là ai?” → “Bác ấy”: chỉ xét các bác vừa kể khi cách gọi và đời đều khớp.
const OLDER_KIN = pattern('^(?<title>ông bà|ông|bà|bác|chú|cô|dì|cậu|dượng|thím|mợ)(?: nội| ngoại| trai| gái)? của\\b');

// Sau câu hỏi vợ/chồng thì dùng người được hỏi. Sau danh sách hoặc câu hỏi về bậc trên
// thì giữ nguyên cụm chỉ hai người để rewritePronoun hỏi lại.
function coupleFollowUp(message, memory) {
    if (!memory?.lastSubject?.name || memory.lastAnswerPeople?.length > 1) return null;
    const text = String(message || '').normalize('NFC').trim();
    const couple = coupleMatcher.match(text);
    if (!couple || OLDER_KIN.match(memory.lastQuestion || '')) return null;
    return { message: memory.lastSubject.name + text.slice(couple.end), kind: 'couple' };
}

function repeatsOlderKin(question, reference) {
    const previous = OLDER_KIN.match(question || '');
    if (!previous || previous.plainMatch) return false;
    const titles = previous.groups.title.toLowerCase().split(/\s+/);
    const title = reference.toLowerCase().split(/\s+/)[0];
    return titles.includes(title === 'ổng' ? 'ông' : title === 'bả' ? 'bà' : title);
}

function rememberedPeople(memory, readings, lookup) {
    const younger = readings.every((reading) => reading.younger) && answersAcrossGenerations(memory, lookup, (answer, subject) => answer > subject);
    // “Cô bé ấy” sau danh sách con trai cần hỏi lại, không lùi về mẹ hoặc người ở lượt trước.
    if (younger && readings.every((reading) => reading.child)) return memory.lastAnswerPeople;
    const answersFirst = younger || readings.some((reading) => reading.recent);
    const answers = memory?.lastAnswerPeople || [];
    const subject = memory?.lastSubject;
    const list = (answersFirst ? [...answers, subject] : [subject, ...answers]).filter((person) => person?.id);
    for (const person of memory?.earlierPeople || []) if (person?.id) list.push(person); // lượt cũ hơn: chỉ khi lượt gần nhất không ai hợp
    return list;
}

// “Anh ấy”, “đứa đó” ưu tiên các con vừa kể khi biết tất cả đều ở đời sau người được hỏi.
function answersAcrossGenerations(memory, lookup, compare) {
    const generation = (person) => Number(lookup(person?.id)?.generation ?? person?.generation) || 0;
    const subject = memory?.lastSubject?.id && generation(memory.lastSubject);
    return subject > 0 && memory.lastAnswerPeople?.length > 0 && memory.lastAnswerPeople.every((person) => {
        const answer = person?.id && generation(person);
        return answer > 0 && compare(answer, subject);
    });
}
function resolvePronounPerson(memory, gender, lookup = () => null, options = {}) {
    const readings = Array.isArray(options.readings) ? options.readings : [{ gender }];
    const remembered = options.remembered || rememberedPeople(memory, readings, lookup);
    for (const candidate of remembered) {
        const profile = lookup(candidate.id) || candidate;
        if (fits(profile, readings, options.self)) return { id: Number(candidate.id), name: candidate.name || profile.display_name || null };
    }
    return null;
}

function describe(profile, candidate) {
    const name = candidate.name || profile?.display_name || `#${candidate.id}`;
    const hints = [];
    if (Number(profile?.gender) === MALE) hints.push('nam');
    if (Number(profile?.gender) === FEMALE) hints.push('nữ');
    if (profile?.generation) hints.push(`đời ${profile.generation}`);
    return { label: name, hint: hints.join(', ') || null, id: Number(candidate.id) };
}

// "Vợ của ông ấy là ai?" -> { message: "Vợ của Đinh Văn Lâm là ai?", person }.
// null: không có đại từ hoặc chưa nhớ ai. { clarify }: có người đã nhắc nhưng không ai hợp với đại từ.
function rewritePronoun(message, memory, lookup = () => null, options = {}) {
    const pronoun = findPronoun(message);
    if (!pronoun) return null;
    const text = String(message).normalize('NFC');
    // “Ông ngoại ấy” không thể suy từ giới tính của cháu, hoặc từ lượt hỏi ông nội.
    const required = pronoun.readings[0].previousQuestion;
    if (required && !memory?.lastQuestion) return null;
    const repeated = !required && !pronoun.readings.some((reading) => reading.child)
        && repeatsOlderKin(memory?.lastQuestion, pronoun.text);
    const answers = (memory?.lastAnswerPeople || []).filter((item) => item?.id);
    // Không có đáp án: không lấy cháu hoặc người ở lượt cũ làm chú, dì, ông, bà.
    if ((required && !required.match(memory.lastQuestion)) || ((required || repeated) && !answers.length)) {
        return askWhich(text, pronoun, [], 'pronoun_mismatch',
            `Chưa rõ “${pronoun.text}” là ai. Bạn hỏi lại kèm tên người đó nhé.`);
    }
    if (pronoun.readings[0].pair) {
        const choices = uniqueById(answers).slice(0, MAX_OPTIONS).map((item) => describe(lookup(item.id), item));
        if (choices.length < 2) return askWhich(text, pronoun, [], 'pronoun_mismatch', 'Chưa rõ bạn muốn hỏi về hai người nào. Bạn hỏi lại kèm tên người cần tra cứu nhé.');
        return askWhich(text, pronoun, choices, 'pronoun_ambiguous', 'Gia phả liệt kê con theo từng người. Bạn muốn xem con của ai?');
    }
    const older = repeated && answersAcrossGenerations(memory, lookup, (answer, subject) => answer < subject);
    const remembered = required || older ? answers : rememberedPeople(memory, pronoun.readings, lookup);
    if (!remembered.length) return null;
    const self = options.self || (options.selfId ? lookup(options.selfId) : null);
    const person = resolvePronounPerson(memory, null, lookup, { readings: pronoun.readings, self, remembered });
    if (person?.name) {
        const tied = tiedAnswers(memory, person, pronoun.readings, lookup, self);
        if (!tied.length) return { message: putName(text, pronoun, person.name), person };
        const options = tied.slice(0, MAX_OPTIONS).map((candidate) => describe(lookup(candidate.id), candidate));
        return askWhich(text, pronoun, options, 'pronoun_ambiguous', `Vừa nhắc tới ${tied.length} người hợp với “${pronoun.text}”: ${options.map((option) => option.label).join(', ')}. Bạn muốn hỏi về ai? (bấm chọn, trả lời số thứ tự hoặc nêu tên)`);
    }
    // Chip chọn người: chỉ những người đã có trong bộ nhớ hội thoại (không lộ thêm ai).
    const choices = uniqueById(remembered).slice(0, MAX_OPTIONS).map((candidate) => describe(lookup(candidate.id), candidate));
    const first = choices[0];
    return askWhich(text, pronoun, choices, 'pronoun_mismatch', `Bạn nói “${pronoun.text}” nhưng người vừa nhắc là ${first.label}${first.hint ? ` (${first.hint})` : ''}, không hợp cách gọi này. Bạn muốn hỏi về ai? (bấm chọn, trả lời số thứ tự hoặc nêu tên)`);
}

// Câu chờ giữ câu gốc và chỗ đại từ để lượt sau chọn "1" / bấm chip thì hỏi lại câu gốc với tên người đã chọn
// (clarificationFlow.resolvePendingClarification).
function askWhich(text, pronoun, choices, kind, question) {
    return {
        clarify: {
            persist: choices.length > 0,
            pending: {
                kind: 'ambiguous_person', intent: 'follow_up_relationship_query', subject: null, message: text,
                options: choices, candidates: [], pronoun: { text: pronoun.text, start: pronoun.start, end: pronoun.end },
            },
            clarification: { kind, question, options: choices.map(({ id, label, hint }) => ({ id, label, hint })), pronoun: pronoun.text },
        },
    };
}

// Lượt trước trả về nhiều người cùng hợp đại từ ("Vợ tôi là ai?" ra hai người, rồi "cô ấy") mà người được hỏi tới
// không hợp hoặc câu chỉ rõ “vừa nhắc”: hỏi lại giữa các đáp án, không tự chọn người đứng đầu.
function tiedAnswers(memory, person, readings, lookup, self) {
    const answers = uniqueById((memory?.lastAnswerPeople || []).filter((item) => item?.id));
    const same = (item) => Number(item?.id) === Number(person.id);
    if (!answers.some(same)) return [];
    if (same(memory?.lastSubject) && !readings.some((reading) => reading.recent)) return [];
    const fitting = answers.filter((item) => fits(lookup(item.id) || item, readings, self));
    return fitting.length > 1 ? fitting : [];
}

// "anh trai cô ấy" -> "anh trai của <tên>": thiếu "của" thì "anh trai Ngô Thị Hoa" bị đọc thành danh xưng kèm tên người.
function putName(text, at, name) {
    const before = text.slice(0, at.start);
    const kinBefore = /\s$/.test(before) && KIN_ONLY.match(before.trim());
    const of = kinBefore ? `${sentenceMode(text) === 'plain' ? 'cua' : 'của'} ` : '';
    return `${before}${of}${name}${text.slice(at.end)}`;
}

function uniqueById(people) {
    const seen = new Set();
    return people.filter((person) => !seen.has(Number(person.id)) && seen.add(Number(person.id)));
}

// Câu gốc có đại từ -> thay đại từ bằng tên người đã chọn ở câu hỏi lại. Chỗ đại từ không còn khớp thì tìm lại.
function replacePronounWith(message, pronoun, name) {
    const text = String(message || '').normalize('NFC');
    const at = pronoun && text.slice(pronoun.start, pronoun.end) === pronoun.text ? pronoun : findPronoun(text);
    if (!at || !name) return text;
    return putName(text, at, name);
}

module.exports = { findPronoun, resolvePronounPerson, rewritePronoun, replacePronounWith, PRONOUNS, coupleFollowUp };
