const { defaultRepository } = require('./clarificationRepository');
const { createCache } = require('../../platform/cache');

const { matchesPending } = require('./pendingPayload');
const MEMORY_TTL_MS = Number(process.env.CHATBOT_MEMORY_TTL_MS || 30 * 60 * 1000);
const MAX_MEMORY_SESSIONS = Number(process.env.CHATBOT_MEMORY_MAX_SESSIONS || 1000);
const MAX_RECENT_ENTITIES = Number(process.env.CHATBOT_MEMORY_MAX_RECENT_ENTITIES || 20);
// Vùng cache theo phiên; ghi lại một phiên thì xóa rồi thêm để mục cập nhật cũ nhất bị bỏ trước khi đầy.
const memoryStore = createCache('chatbot.conversationMemory', { max: MAX_MEMORY_SESSIONS, ttlMs: MEMORY_TTL_MS });
let repository = defaultRepository;

// Chỉ dùng cho test: thay repository bằng DB giả.
function setClarificationRepository(next) {
    repository = next || defaultRepository;
}

function normalizePart(value, fallback = 'anonymous') {
    const text = String(value || '').trim();
    return text || fallback;
}

function buildConversationSessionId({ sessionId, userId, clanId } = {}) {
    const scopedUserId = normalizePart(userId);
    const scopedClanId = normalizePart(clanId, 'no-clan');
    const scopedSessionId = normalizePart(sessionId, `${scopedUserId}:${scopedClanId}`);
    return `${scopedUserId}:${scopedClanId}:${scopedSessionId}`;
}

function memoryKey(sessionId) {
    if (typeof sessionId === 'object' && sessionId !== null) return buildConversationSessionId(sessionId);
    return normalizePart(sessionId);
}

function now() {
    return Date.now();
}

function emptyMemory(key) {
    return {
        sessionId: key,
        mentionedMembers: [],
        currentFocusMember: null,
        lastRelationQuery: null,
        conversationState: {},
        recentEntities: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        expiresAt: now() + MEMORY_TTL_MS,
    };
}

function isExpired(memory) {
    return Number(memory?.expiresAt || 0) <= now();
}

function pruneMemoryStore() {
    memoryStore.prune();
}

function normalizeMember(value) {
    if (!value) return null;
    const id = Number(value.id || value.personId || value.person_id);
    if (!Number.isFinite(id) || id <= 0) return null;
    return {
        id,
        name: value.name || value.display_name || value.displayName || null,
        relationshipLabel: value.relationshipLabel || value.relationship_label || null,
        updatedAt: new Date().toISOString(),
    };
}

function mergeMembers(existing = [], nextMembers = []) {
    const merged = new Map();
    for (const item of existing) {
        const member = normalizeMember(item);
        if (member) merged.set(member.id, { ...member, ...item });
    }
    for (const item of nextMembers) {
        const member = normalizeMember(item);
        if (member) merged.set(member.id, { ...(merged.get(member.id) || {}), ...member });
    }
    return [...merged.values()].slice(-MAX_RECENT_ENTITIES);
}

function getConversationMemory(sessionId) {
    const key = memoryKey(sessionId);
    const memory = memoryStore.get(key) || null;
    if (!memory) return null;
    if (isExpired(memory)) {
        memoryStore.delete(key);
        return null;
    }
    return memory;
}

const MAX_EARLIER_PEOPLE = 6;

// Người nhắc ở các lượt trước lượt vừa rồi (mới nhất trước, tối đa 6), để "ông ấy" vẫn hiểu khi người đó không có
// trong lượt gần nhất ("Vợ của X là ai?" -> "Bà ấy sinh năm nào?" -> "Con của ông ấy?"). Chỉ đổi khi lượt mới ghi người.
function earlierPeopleAfter(current, patch) {
    if (!('lastSubject' in patch) && !('lastAnswerPeople' in patch)) return current.earlierPeople || [];
    const seen = new Set([patch.lastSubject, ...(patch.lastAnswerPeople || [])].map((person) => Number(person?.id)).filter(Boolean));
    const list = [];
    for (const person of [current.lastSubject, ...(current.lastAnswerPeople || []), ...(current.earlierPeople || [])]) {
        const id = Number(person?.id);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        list.push({ id, name: person.name || null });
    }
    return list.slice(0, MAX_EARLIER_PEOPLE);
}

function updateConversationMemory(sessionId, patch = {}) {
    const key = memoryKey(sessionId);
    pruneMemoryStore();
    const current = getConversationMemory(key) || emptyMemory(key);
    const focusMember = normalizeMember(patch.currentFocusMember || patch.targetPerson || patch.person || (
        patch.lastMentionedPersonId
            ? {
                id: patch.lastMentionedPersonId,
                name: patch.lastMentionedPersonName,
                relationshipLabel: patch.lastRelationshipLabel,
            }
            : null
    ));
    const mentionedMembers = mergeMembers(
        current.mentionedMembers || [],
        [
            ...(Array.isArray(patch.mentionedMembers) ? patch.mentionedMembers : []),
            ...(focusMember ? [focusMember] : []),
        ]
    );
    const recentEntities = mergeMembers(
        current.recentEntities || [],
        [
            ...(Array.isArray(patch.recentEntities) ? patch.recentEntities : []),
            ...(focusMember ? [focusMember] : []),
        ]
    );
    const next = {
        ...current,
        ...patch,
        mentionedMembers,
        recentEntities,
        earlierPeople: earlierPeopleAfter(current, patch),
        currentFocusMember: focusMember || patch.currentFocusMember || current.currentFocusMember || null,
        lastRelationQuery: patch.lastRelationQuery || (patch.lastRelationshipPath ? {
            relationshipLabel: patch.lastRelationshipLabel || null,
            relationshipPath: patch.lastRelationshipPath || null,
            pathNodes: patch.lastPathNodes || null,
            evidence: patch.lastEvidence || null,
        } : current.lastRelationQuery || null),
        conversationState: {
            ...(current.conversationState || {}),
            ...(patch.conversationState || {}),
        },
        sessionId: key,
        updatedAt: new Date().toISOString(),
        expiresAt: now() + MEMORY_TTL_MS,
    };
    memoryStore.delete(key);
    memoryStore.set(key, next);
    return next;
}

function clearConversationMemory(sessionId) {
    const key = memoryKey(sessionId);
    memoryStore.delete(key);
}

// Xóa mọi phiên nhớ của một tài khoản trong một dòng họ (khóa dạng "user:clan:session").
function clearUserConversationMemory(userId, clanId) {
    const prefix = `${normalizePart(userId)}:${normalizePart(clanId, 'no-clan')}:`;
    memoryStore.deleteWhere((key) => key.startsWith(prefix));
}

// ---- Câu hỏi lại đang chờ: lưu DB (sống qua khởi động lại), bộ nhớ tiến trình chỉ là dự phòng khi chưa có bảng ----

function canPersist(scope) {
    return Number(scope?.accountId) > 0 && Number(scope?.conversationId) > 0;
}

async function savePendingClarification(scope, pending) {
    if (pending && scope?.viewKey) pending.viewKey = await scope.viewKey(); // lượt sau so quyền xem (currentVisibility.js)
    if (scope?.memorySessionId) updateConversationMemory(scope.memorySessionId, { pendingClarification: pending });
    if (canPersist(scope)) await repository.savePending({ accountId: scope.accountId, conversationId: scope.conversationId, payload: pending });
}

async function loadPendingClarification(scope) {
    const cached = scope?.memorySessionId && getConversationMemory(scope.memorySessionId)?.pendingClarification;
    if (canPersist(scope)) {
        const stored = await repository.loadPending({ accountId: scope.accountId, conversationId: scope.conversationId });
        if (stored.available) return stored.payload || null;
        if (!matchesPending(cached, stored.memoryDigest)) return null;
    }
    return cached || null;
}

async function clearPendingClarification(scope) {
    if (scope?.memorySessionId && getConversationMemory(scope.memorySessionId)) {
        updateConversationMemory(scope.memorySessionId, { pendingClarification: null });
    }
    if (canPersist(scope)) await repository.clearPending({ accountId: scope.accountId, conversationId: scope.conversationId });
}

function rememberClarificationChoice(sessionId, subjectKey, choice) {
    if (!sessionId || !subjectKey) return;
    const current = getConversationMemory(sessionId)?.conversationState?.choices || {};
    updateConversationMemory(sessionId, { conversationState: { choices: { ...current, [subjectKey]: choice } } });
}

function recallClarificationChoices(sessionId) {
    return getConversationMemory(sessionId)?.conversationState?.choices || {};
}

// ---- Lựa chọn lâu dài theo tài khoản (vd cách hiểu "chú năm" Nam/Bắc) ----

async function getAccountPreference(accountId, key) {
    if (!(Number(accountId) > 0)) return null;
    const result = await repository.getPreference({ accountId, key });
    return result.available ? result.value : null;
}

async function setAccountPreference(accountId, key, value) {
    if (!(Number(accountId) > 0)) return false;
    return Boolean((await repository.setPreference({ accountId, key, value })).available);
}

module.exports = {
    setClarificationRepository,
    savePendingClarification,
    loadPendingClarification,
    clearPendingClarification,
    rememberClarificationChoice,
    recallClarificationChoices,
    getAccountPreference,
    setAccountPreference,
    clearUserConversationMemory,
    buildConversationSessionId,
    getConversationMemory,
    updateConversationMemory,
    clearConversationMemory,
    pruneMemoryStore,
};
