const historyEndpoints = require('./chatbotHistoryEndpoints');
const lookupEndpoints = require('./chatbotLookupEndpoints');
const { ambiguityResponse } = require('./chatbotPeople');
const { sanitizeMessage } = require('./chatbotSecurity');
const { buildEventCommandPayload, personEventDate } = require('./handlers/eventCommands');

exports.ask = require('./chatbotAsk').ask;
exports.feedback = historyEndpoints.feedback;
exports.history = historyEndpoints.history;
exports.clearHistory = historyEndpoints.clearHistory;
exports.suggestions = lookupEndpoints.suggestions;
exports.getRelationshipById = lookupEndpoints.getRelationshipById;
exports.getPath = lookupEndpoints.getPath;

exports.voice = async (req, res) => {
    const transcript = sanitizeMessage(req.body?.transcript || req.body?.message || '');
    if (!transcript) {
        return res.status(400).json({
            success: false,
            code: 'VOICE_TRANSCRIPT_REQUIRED',
            message: 'Voice API hiện nhận transcript văn bản. Tầng speech-to-text sẽ gọi endpoint này sau khi nhận diện giọng nói.',
        });
    }
    req.body = { ...req.body, message: transcript };
    return exports.ask(req, res);
};

// Chỉ để test.
exports.__test = { ambiguityResponse, buildEventCommandPayload, personEventDate };
