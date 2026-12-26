const { buildBiographyFacts } = require('./biographyFacts');
const { generateBiographyDraft, assertCanDraftBiography } = require('./biographyService');
const llm = require('../../platform/ai');
const { callGroq } = llm;
const postDraft = require('./postDraft.service');
const fundSummary = require('./fundSummary.service');
const { parseModelJson } = require('./modelJson');
const { normalizeText } = require('./aiInput');
const { buildEventAiPayload, buildEventFormPrompt, normalizeEventFormResult } = require('./eventForm');
const { emptyGenealogyExtractResult, appendWarning, normalizeGenealogyExtractResult, buildGenealogyPrompt } = require('./genealogyExtract');
const repository = require('./ai.repository');

const MAX_EVENT_PROMPT_LENGTH = 2000;
const MAX_GENEALOGY_PROMPT_LENGTH = 6000;
const VALID_GENEALOGY_INPUT_SOURCES = new Set(['text', 'voice_transcript']);

const success = body => ({ body });
const failure = (status, message) => ({ status, body: { success: false, message } });
const unavailable = message => ({ status: 503, body: { success: false, code: 'AI_UNAVAILABLE', message } });

async function generateEventFormAI(user, input) {
    const accountId = user?.account_id || user?.id || null;
    if (!accountId) {
        return failure(401, 'Bạn cần đăng nhập để sử dụng AI lập kế hoạch sự kiện');
    }

    const body = input || {};
    const normalizedPrompt = normalizeText(body.prompt, MAX_EVENT_PROMPT_LENGTH);
    if (!normalizedPrompt) {
        return failure(400, 'Vui lòng nhập vấn đề hoặc yêu cầu cần AI lập kế hoạch');
    }

    const aiPayload = buildEventAiPayload(body, normalizedPrompt);
    // 20 việc dài hơn 1800 token ở vài model: câu trả lời bị cắt thì JSON hỏng, nên yêu cầu trọn câu trả lời.
    const raw = await callGroq(buildEventFormPrompt(), JSON.stringify(aiPayload, null, 2), 2400, undefined, { requireComplete: true });
    const parsed = raw ? parseModelJson(raw) : null;
    if (!parsed) {
        // Không trả form giả khi AI lỗi để người dùng biết cần thử lại.
        return unavailable('AI tạm thời không phản hồi. Vui lòng thử lại sau hoặc tạo sự kiện thủ công.');
    }
    const normalized = normalizeEventFormResult(parsed, aiPayload);
    return success({ success: true, ...normalized });
}

// Soạn BẢN NHÁP tiểu sử / lời tưởng niệm từ dữ liệu trên cây. Không ghi vào people: người dùng tự đọc, sửa và bấm Lưu.
function prepareBiographyDraft(id, input) {
    const startedAt = Date.now();
    const personId = Number(id);
    const body = input || {};
    const options = {
        purpose: body.purpose === 'memorial' ? 'memorial' : 'biography',
        tone: body.tone === 'warm' ? 'warm' : 'formal',
        length: body.length === 'medium' ? 'medium' : 'short',
        language: body.language === 'en' ? 'en' : 'vi',
    };
    return { startedAt, personId, options, clanId: null, result: null };
}

async function draftBiography(user, draft, permissions) {
    const { personId, options } = draft;
    const access = await assertCanDraftBiography(user, personId, permissions);
    if (!access.ok) return failure(access.status, access.message);
    draft.clanId = access.person?.clan_id;

    const facts = await buildBiographyFacts(personId, user);
    if (!facts) return failure(404, 'Không tìm thấy người trong gia phả.');
    if (options.purpose === 'memorial' && facts.person.is_living) {
        return failure(400, 'Chỉ soạn lời tưởng niệm cho người đã mất.');
    }

    draft.result = await generateBiographyDraft(facts, options);
    return success({ success: true, ...draft.result });
}

function auditBiographyDraft(user, { startedAt, personId, options, clanId, result }, errorText) {
    // Nhật ký tối thiểu (không lưu dữ kiện cá nhân). Bảng ai_audit_logs có thể chưa tồn tại ở mọi môi trường nên không để lỗi chặn phản hồi.
    repository.insertBiographyAudit([
        Number(user?.id) || null,
        personId || null,
        Number(clanId) || null,
        user?.role_name || null,
        `biography:${options.purpose}:${options.language}:${result?.source || 'none'}:${(result?.warnings || []).join('|')}`.slice(0, 200),
        result ? 1 : 0,
        Date.now() - startedAt,
        errorText,
    ]).catch(() => {});
}

// Soạn bài đăng/thông báo: chỉ trả bản nháp, không ghi DB. Dữ kiện sự kiện do server đọc theo event_id.
async function generatePostDraftAI(user, input, resolveClanId) {
    const accountId = user?.account_id || user?.id || null;
    if (!accountId) {
        return failure(401, 'Bạn cần đăng nhập để sử dụng AI soạn bài');
    }

    const body = input || {};
    const options = postDraft.normalizeOptions(body);
    const eventId = body.event_id === undefined || body.event_id === null ? '' : String(body.event_id).trim();
    if (!options.idea && !eventId) {
        return failure(400, 'Vui lòng nhập ý tưởng hoặc chọn một sự kiện');
    }

    if (!llm.isGroqConfigured()) {
        return unavailable('AI chưa được cấu hình. Vui lòng soạn bài thủ công.');
    }

    let eventFacts = null;
    if (eventId) {
        const clanId = await resolveClanId();
        eventFacts = await postDraft.loadEventFacts(eventId, { clanId, userId: user.id });
        if (!eventFacts) {
            return failure(404, 'Không tìm thấy sự kiện hoặc bạn không có quyền xem');
        }
        if (!body.kind) options.kind = postDraft.kindFromEventType(eventFacts.type);
    }

    const userPrompt = postDraft.buildUserPrompt(eventFacts, options);
    const raw = await llm.callGroq(postDraft.buildSystemPrompt(options), userPrompt, 900, undefined, { requireComplete: true });
    const draft = postDraft.parseDraft(raw);
    if (!draft) {
        return unavailable('AI tạm thời không phản hồi. Vui lòng thử lại sau hoặc soạn bài thủ công.');
    }
    const warnings = postDraft.findUnverifiedDateTimes(`${draft.title} ${draft.content}`, userPrompt);
    return success({
        success: true,
        draft: true,
        title: draft.title,
        content: draft.content,
        facts_used: postDraft.eventFactsToList(eventFacts),
        unverified: warnings,
        options,
    });
}

// Tóm tắt quỹ: server tự tính số liệu đã duyệt trong kỳ, AI chỉ diễn đạt; chỉ trả kết quả, không ghi DB.
async function generateFundSummaryAI(input, resolveScope) {
    const body = input || {};
    const range = fundSummary.resolveRange(body);
    if (range.error) return failure(400, range.error);

    if (!llm.isGroqConfigured()) {
        return unavailable('AI chưa được cấu hình. Bạn vẫn xem được các số liệu quỹ bên dưới.');
    }

    const scope = await resolveScope();
    if (!scope.clanId) return failure(scope.status || 400, scope.message);

    const numbers = await fundSummary.loadFundAggregates(scope.clanId, range);
    const base = { success: true, clan_id: scope.clanId, period: range.period, from: range.from, to: range.to, numbers };
    if (!fundSummary.hasActivity(numbers)) {
        return success({ ...base, summary: `Trong ${range.label} chưa có khoản thu hoặc chi nào đã được duyệt.`, unverified: [], ai: false });
    }

    const factsText = fundSummary.buildFactsText(numbers);
    const raw = await llm.callGroq(fundSummary.buildSystemPrompt(), `SỐ LIỆU QUỸ:
${factsText}`, 600);
    const summary = fundSummary.parseSummary(raw);
    if (!summary) {
        return unavailable('AI tạm thời không phản hồi. Vui lòng thử lại sau.');
    }
    return success({ ...base, summary, unverified: fundSummary.findUnverifiedNumbers(summary, numbers, factsText), ai: true });
}

async function extractGenealogyAI(user, input) {
    const accountId = user?.account_id || user?.id || null;
    if (!accountId) {
        return failure(401, 'Bạn cần đăng nhập để sử dụng AI gia phả');
    }

    const body = input || {};
    const prompt = normalizeText(body.prompt, MAX_GENEALOGY_PROMPT_LENGTH);
    const inputSource = VALID_GENEALOGY_INPUT_SOURCES.has(body.input_source) ? body.input_source : 'text';
    if (!prompt) {
        const result = emptyGenealogyExtractResult();
        appendWarning(result, 'empty_prompt', 'Prompt không được để trống.', []);
        return { status: 400, body: result };
    }

    const aiPayload = { input_source: inputSource, prompt };

    const raw = await callGroq(buildGenealogyPrompt(), JSON.stringify(aiPayload, null, 2), 2400, undefined, { requireComplete: true });
    const parsed = raw ? parseModelJson(raw) : null;
    const result = normalizeGenealogyExtractResult(parsed || {}, inputSource);
    if (!raw) {
        appendWarning(result, 'ai_model_unavailable', 'Chưa cấu hình GROQ_API_KEY hoặc AI tạm thời không phản hồi.', []);
    } else if (!Array.isArray(parsed?.members)) {
        appendWarning(result, 'ai_response_invalid', 'AI trả kết quả dở dang nên chưa trích xuất được. Vui lòng thử lại hoặc chia đoạn mô tả ngắn hơn.', []);
    }
    return success(result);
}

function genealogyFailure() {
    const result = emptyGenealogyExtractResult();
    appendWarning(result, 'ai_generation_failed', 'AI không thể trích xuất dữ liệu gia phả lúc này.', []);
    return result;
}

module.exports = {
    generateEventFormAI, prepareBiographyDraft, draftBiography, auditBiographyDraft,
    generatePostDraftAI, generateFundSummaryAI, extractGenealogyAI, genealogyFailure,
};
