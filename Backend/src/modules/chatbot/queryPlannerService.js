const intentParser = require('./intentParserService');
const { planChatbotQuery } = require('./chatbotAI');
const { validatePlannerOutput } = require('./plannerValidatorService');
const { parseRelationshipExpression } = require('./relationshipParsing');
const db = require('../../config/db');
const { redactContactText } = require('./contactText');

const DETERMINISTIC_RULE_INTENTS = new Set([
    'person_anniversary',
    'event_lookup',
    'clan_info',
    'child_status',
    'same_generation',
    'list_ancestors',
    'compare_relationship',
    'find_by_kinship',
    'find_generation',
    'find_parents',
    'find_relationship',
    'find_spouse',
    'clan_history',
    'events_upcoming',
    'general_chat',
    'list_children',
    'nearest_relatives',
    'kinship_call_term',
    'descendant_count',
    'memories_stories',
    'person_exists',
    'person_info',
    'self_identity',
    'stats_count',
    'customs_knowledge',
    'plan_event',
]);

function plannerMetadata(source, accepted, extra = {}) {
    return {
        source,
        accepted: Boolean(accepted),
        ...extra,
    };
}

// Nhật ký chỉ giữ thứ cần để soát kế hoạch của LLM: câu hỏi và mã định danh. Không lưu lịch sử chat,
// hồ sơ người hỏi hay địa chỉ nhà thờ họ; email và số điện thoại gõ trong câu hỏi hoặc lọt vào câu trả lời được che.
function auditRequest(request = {}) {
    return {
        message: String(request.message || ''),
        context: request.context || {},
        historyCount: Array.isArray(request.history) ? request.history.length : 0,
        hasMemory: Boolean(request.memory),
    };
}
// Che từng chuỗi trước khi ghép JSON: che trên cả chuỗi JSON thì mã số hoặc độ tin cậy dài từ 9 chữ số cũng bị coi là số
// điện thoại, JSON hỏng và cột kiểu JSON từ chối cả dòng nhật ký.
const PHONE_LIKE = 1e8;
const auditJson = (value) => JSON.stringify(value || {}, (_, item) => (
    typeof item === 'string' || (Number.isInteger(item) && item >= PHONE_LIKE) ? redactContactText(String(item)) : item
));

async function auditPlanner({ userId, clanId, request, response, accepted, rejectionReason }) {
    try {
        await db.query(
            `
            INSERT INTO chatbot_ai_audit_logs
              (account_id, clan_id, purpose, request_json, response_json, accepted, rejection_reason)
            VALUES (?, ?, 'chatbot_plan', ?, ?, ?, ?)
            `,
            [
                Number(userId) || null,
                Number(clanId) || null,
                auditJson(auditRequest(request)),
                auditJson(response),
                accepted ? 1 : 0,
                redactContactText(rejectionReason) || null, // có thể kèm nguyên văn chữ LLM trả về
            ]
        );
    } catch (_) {
        // Audit logging must never block chatbot fallback behavior.
    }
}

async function planQuery({
    message,
    memory,
    userId,
    clanId,
    currentMemberId,
    history,
    userProfile,
    clanContext,
    forceAI = false,
} = {}) {
    const rulePlan = intentParser.parse(message);
    if (
        rulePlan.intent
        && rulePlan.intent !== 'unknown'
        && (!forceAI || DETERMINISTIC_RULE_INTENTS.has(rulePlan.intent) || rulePlan.graphOnly)
    ) {
        return {
            plan: rulePlan,
            planner: plannerMetadata('rule_parser', true),
        };
    }

    // Câu hỏi thuần xưng hô ("Chú tôi tên gì?", "Anh họ tôi là ai?") được giải bằng
    // đồ thị gia phả, không cần gọi LLM.
    if (!rulePlan.intent || rulePlan.intent === 'unknown') {
        const expression = parseRelationshipExpression(message);
        if (!expression.needsClarification) {
            return {
                plan: {
                    intent: 'relationship_expression',
                    confidence: expression.confidence,
                    entities: {},
                    ast: { base: 'me', steps: expression.chain },
                    expression: expression.chain,
                    terms: expression.terms,
                    readings: expression.readings,
                },
                planner: plannerMetadata('rule_expression', true),
            };
        }
    }

    const aiRequest = {
        message,
        memory,
        context: {
            userId,
            clanId,
            currentMemberId,
        },
        history: history || [],
        userProfile: userProfile || {},
        clanContext: clanContext || {},
    };
    const aiResult = await planChatbotQuery(aiRequest);

    if (!aiResult.success) {
        await auditPlanner({
            userId,
            clanId,
            request: aiRequest,
            response: aiResult,
            accepted: false,
            rejectionReason: aiResult.code || 'ai_server_unavailable',
        });
        return {
            plan: rulePlan,
            planner: plannerMetadata('llm_planner', false, {
                fallback: 'rule_parser',
                reason: aiResult.code || 'ai_server_unavailable',
            }),
        };
    }

    const validated = validatePlannerOutput(aiResult.data);
    await auditPlanner({
        userId,
        clanId,
        request: aiRequest,
        response: aiResult.data,
        accepted: validated.ok,
        rejectionReason: validated.ok ? null : validated.reason,
    });

    if (!validated.ok) {
        return {
            plan: rulePlan,
            planner: plannerMetadata('llm_planner', false, {
                fallback: 'rule_parser',
                reason: validated.reason,
            }),
        };
    }

    return {
        plan: {
            intent: validated.plan.intent,
            confidence: validated.plan.confidence ?? Math.max(Number(rulePlan.confidence || 0), 0.5),
            entities: validated.plan.entities || {},
            ast: validated.plan.ast || null,
            expression: validated.plan.expression || null,
            subtype: validated.plan.subtype || null,
        },
        planner: plannerMetadata('llm_planner', true, {
            confidence: validated.plan.confidence ?? null,
        }),
    };
}

module.exports = {
    planQuery,
};
