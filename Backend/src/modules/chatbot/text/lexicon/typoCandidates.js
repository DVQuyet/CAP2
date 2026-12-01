const { QUESTION_WORDS } = require('./words');
const { KINSHIP_TERMS } = require('./kinship');
const { VOWELS, KEYBOARDS } = require('./typos');

const words = new Set([...QUESTION_WORDS, ...KINSHIP_TERMS.flatMap(({ forms }) => forms.flatMap(form => form.split(' ')))]);
const encoded = new Map();

// Sinh hai kiểu VNI: gõ phím mũ ngay sau nguyên âm hoặc cuối vần (no6i5, noi65).
function keyboardForms(word, { shapes, tones }) {
    let stem = '', tone = '';
    for (const letter of word) {
        const row = VOWELS.find(group => group.includes(letter));
        const base = row ? row[0] : letter;
        if (row && row.indexOf(letter) > 0) tone = tones[row.indexOf(letter) - 1];
        stem += shapes[base] || base;
    }
    const delayed = stem.replace(/[678]/g, '') + (stem.match(/[678]/g) || []).join('');
    return [stem + tone, delayed + tone];
}

for (const word of words) {
    for (const keyboard of KEYBOARDS) {
        for (const form of keyboardForms(word, keyboard)) {
            if (form === word) continue;
            if (!encoded.has(form)) encoded.set(form, new Set());
            encoded.get(form).add(word);
        }
    }
}

function substitutions(word, groups, initial) {
    const matches = [];
    for (const group of groups) {
        for (const from of group) {
            if (!(initial ? word.startsWith(from) : word.endsWith(from))) continue;
            for (const to of group) {
                if (to === from) continue;
                const candidate = initial ? to + word.slice(from.length) : word.slice(0, -from.length) + to;
                if (words.has(candidate)) matches.push(candidate);
            }
        }
    }
    return matches;
}

module.exports = { words, encoded, substitutions };
