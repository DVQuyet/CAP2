// Trả lời câu hỏi quê quán của nhiều người: theo nơi ("Những ai quê Quảng Nam?") và cùng quê với một người.
// Chỉ kể người có trong đồ thị theo quyền người hỏi, chỉ đọc cột quê quán (không đụng địa chỉ hiện tại).
// Tỉnh đã sáp nhập năm 2025: hỏi tên mới thì kể thêm người ghi tên cũ và nói rõ "nay thuộc..."; hỏi tên cũ thì chỉ người ghi tên cũ.
const relationshipEngine = require('./relationshipEngine');
const { provinceOf, recordedProvince, peopleMentioning, samePlace } = require('./hometownPlace');
const { sentenceMode } = require('./text/vietnameseText');
const { listText } = require('./peopleListText');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');
const { loadPeopleFields } = require('./peopleFields.repository');

const hasHometown = (person) => Boolean(String(person.hometown || '').trim());

// Người ghi tên tỉnh khác nhưng nay cùng một đơn vị, gộp theo tên đã ghi.
function mergedGroups(people, province, options) {
    const groups = new Map();
    for (const person of people) {
        const recorded = recordedProvince(person.hometown, options);
        if (!recorded || recorded.now !== province.now || samePlace(recorded, province)) continue;
        if (!groups.has(recorded.name)) groups.set(recorded.name, []);
        groups.get(recorded.name).push(person);
    }
    return [...groups].map(([name, members]) => ({ name, members }));
}

function missingNote(people) {
    const missing = people.filter((person) => !hasHometown(person)).length;
    return missing ? ` (${missing} người chưa ghi quê quán nên không tính được.)` : '';
}

const peopleOfProvince = (people, province, options) => people.filter((person) => {
    const recorded = recordedProvince(person.hometown, options);
    return recorded && samePlace(recorded, province);
});

function describeProvince(people, province, options) {
    const direct = peopleOfProvince(people, province, options);
    const isOldName = province.name !== province.now;
    const merged = isOldName ? [] : mergedGroups(people, province, options);
    const nowNote = isOldName ? ` ${province.name} nay thuộc ${province.unit}.` : '';
    const mergedText = merged.map(({ name, members }) => `${members.length} người ghi quê ${name}, nay thuộc ${province.unit}: ${listText(members)}`).join('; ');
    const all = [...direct, ...merged.flatMap((group) => group.members)];
    if (direct.length) {
        const more = mergedText ? ` Ngoài ra có ${mergedText}.` : '';
        return { answer: `Gia phả ghi ${direct.length} người có quê quán ở "${province.name}": ${listText(direct)}.${more}${nowNote}${missingNote(people)}`, people: all };
    }
    if (mergedText) return { answer: `Gia phả không ghi ai có quê quán đúng tên "${province.name}", nhưng có ${mergedText}.${missingNote(people)}`, people: all };
    return { answer: `Gia phả chưa ghi ai có quê quán ở "${province.name}".${nowNote}${missingNote(people)}`, people: [] };
}

// Hàm thuần: danh sách theo nơi. Tên tỉnh thì so phần cuối của quê quán; tên làng, xã, huyện thì tìm trong cả ô.
function describeByPlace(people, place) {
    const province = provinceOf(place);
    if (province) {
        const strict = sentenceMode(place) === 'plain' ? null : describeProvince(people, province, { strict: true });
        return strict?.people.length ? strict : describeProvince(people, province);
    }
    const matched = peopleMentioning(people, place);
    if (!matched.length) return { answer: `Gia phả chưa ghi ai có quê quán ở "${place}".${missingNote(people)}`, people: [] };
    return { answer: `Gia phả ghi ${matched.length} người có quê quán ở "${place}": ${listText(matched)}.${missingNote(people)}`, people: matched };
}

// Hàm thuần: người khác cùng tỉnh, thành với reference (theo tên đã ghi; thêm tên khác nay cùng một đơn vị).
function describeSameHometown(people, reference, self = false) {
    const who = self ? 'bạn' : relationshipEngine.personName(reference);
    if (!hasHometown(reference)) return { answer: `Gia phả chưa ghi quê quán của ${who} nên tôi chưa tìm được người cùng quê.`, people: [] };
    const others = people.filter((person) => Number(person.id) !== Number(reference.id));
    const province = recordedProvince(reference.hometown);
    const intro = `Quê quán của ${who} ghi trong gia phả là ${String(reference.hometown).trim()}.`;
    const place = province ? province.name : String(reference.hometown).trim();
    const same = province ? peopleOfProvince(others, province) : peopleMentioning(others, place);
    const merged = province ? mergedGroups(others, province) : [];
    const mergedText = merged.length
        ? ` Nay cùng thuộc ${province.unit} còn có ${merged.map(({ name, members }) => `${members.length} người ghi quê ${name}: ${listText(members)}`).join('; ')}.`
        : '';
    const main = same.length ? `Có ${same.length} người khác cùng quê ${place}: ${listText(same)}.` : `Chưa ghi ai khác cùng quê ${place}.`;
    return { answer: `${intro} ${main}${mergedText}${missingNote(others)}`, people: [...same, ...merged.flatMap((group) => group.members)] };
}

async function peopleWithHometown(clanId, graph, extra = null) {
    const people = new Map([...graph.people, ...(extra ? [[Number(extra.id), extra]] : [])]);
    const fields = await loadPeopleFields(clanId, [...people.keys()], ['hometown']);
    return new Map([...people].map(([id, person]) => [Number(id), { ...person, hometown: fields.get(Number(id))?.hometown }]));
}

// ctx.parsed.entities: { place } hoặc { person: { self, names } }. Dùng cho hometown_list và member_list (kind hometown).
async function handleHometownList(ctx) {
    const { clanId, parsed } = ctx;
    const { place, person: side } = parsed.entities;
    const asked = side ? await loadAskedPerson(ctx, side) : { graph: await relationshipEngine.loadClanGraph(clanId) };
    if (!asked.graph) return asked.payload;
    const people = await peopleWithHometown(clanId, asked.graph, asked.person);
    const result = side
        ? describeSameHometown([...people.values()], people.get(Number(asked.person.id)), side.self)
        : describeByPlace([...people.values()], place);
    return { success: true, intent: parsed.intent, answer: result.answer, confidence: parsed.confidence || 0.86, people: peopleRefs(result.people) };
}

module.exports = { handleHometownList, describeByPlace, describeSameHometown };
