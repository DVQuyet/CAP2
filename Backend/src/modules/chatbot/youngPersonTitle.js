const { splitKinshipTerms } = require('./kinshipTermService');
const { normalizeAccented } = require('./text/vietnameseText');

const TITLE = /^(con|thằng|cái|bé|cu) (.+)$/u;
const RELATION_OR_SELF = /^(?:của|tôi|mình|tui|tớ|trai|gái|dâu|rể|nuôi|riêng|cả|út|trưởng|thứ|bé|nít)(?: |$)/u;

function resolveYoungPersonTitle(names, graph, findByName, limit) {
    if (!graph) return null;
    for (const original of names) {
        const title = TITLE.exec(normalizeAccented(original));
        if (!title) continue;
        const [, term, name] = title;
        if (RELATION_OR_SELF.test(name) || splitKinshipTerms(name).terms.length) continue;
        const matches = findByName(name).filter((person) => !person.nearMatch);
        if (!matches.length) continue;
        const males = term === 'thằng' ? matches.filter((person) => Number(person.gender) === 1) : [];
        const calledByName = males.length ? males : matches;
        const children = term === 'con' ? matches.flatMap((person) => graph.kinship.childIds(person.id)
            .map((id) => graph.people.get(Number(id))).filter(Boolean)) : [];
        const candidates = [...new Map([...calledByName, ...children].map((person) => [Number(person.id), person])).values()].slice(0, limit);
        if (candidates.length === 1) return { status: 'resolved', person: candidates[0], candidates };
        return { status: 'ambiguous', candidates, requiresChoice: true };
    }
    return null;
}

module.exports = { resolveYoungPersonTitle };
