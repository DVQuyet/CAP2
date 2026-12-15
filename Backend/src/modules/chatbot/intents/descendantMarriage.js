const { parseGrandchildByGender } = require('./namedDescendants');
const { words, isSelf } = require('./accentMatch');
const { splitKinshipTerms } = require('../kinshipTermService');

const CHILD = words('^con (?<sex>trai|gái) (?:của )?{title} (?<name>\\S+)$');
const GIRL = words('^gái$');

function parseDescendantMarriage(subject) {
    const grandchildren = parseGrandchildByGender(subject);
    if (grandchildren) return { ...grandchildren, entities: { ...grandchildren.entities, marriage: true } };
    const child = CHILD.match(subject);
    if (!child || isSelf(child.groups.name) || !splitKinshipTerms(subject.split(' ').slice(-2).join(' ')).rest.length) return null;
    return {
        intent: 'named_descendants',
        graphOnly: true,
        confidence: 0.84,
        entities: {
            personName: child.groups.name,
            gender: GIRL.test(child.groups.sex) ? 2 : 1,
            terms: ['con'],
            chain: ['child'],
            marriage: true,
        },
    };
}

module.exports = { parseDescendantMarriage };
