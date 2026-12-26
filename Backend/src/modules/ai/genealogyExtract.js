const { normalizeText, validIsoDate } = require('./aiInput');

function emptyGenealogyExtractResult() {
    return {
        members: [],
        relationships: [],
        uncertain_items: [],
        warnings: [],
        summary: {
            total_members_detected: 0,
            total_relationships_detected: 0,
            needs_human_review: true,
        },
    };
}

function appendWarning(result, warningType, message, relatedIds = []) {
    result.warnings.push({
        warning_type: warningType,
        message,
        related_ids: relatedIds,
    });
}

function normalizeGender(value) {
    const text = String(value || '').toLowerCase().trim();
    if (['male', 'nam', 'm', '1'].includes(text)) return 'male';
    if (['female', 'nu', 'nữ', 'f', '2'].includes(text)) return 'female';
    return null;
}

function normalizeLivingStatus(value, deathYear, deathDate) {
    const status = ['string', 'number', 'boolean'].includes(typeof value) ? String(value).normalize('NFC').trim().toLowerCase() : '';
    if (['1', 'true', 'living', 'alive', 'sống', 'song', 'còn sống', 'con song'].includes(status)) return 1;
    if (['0', 'false', 'dead', 'deceased', 'lost', 'passed', 'passed away', 'mất', 'mat', 'đã mất', 'da mat'].includes(status)) return 0;
    return deathYear || deathDate ? 0 : null;
}

function normalizeDeathDate(value) {
    const date = typeof value === 'string' ? validIsoDate(value) : null;
    const timestamp = Date.parse(date);
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date ? date : null;
}

function normalizeGenealogyMember(member, index) {
    const temporaryId = normalizeText(member.temporary_id, 40) || normalizeText(member.id, 40) || `p${index}`;
    const year = ['string', 'number'].includes(typeof member.death_year) ? Number(member.death_year) : 0;
    const deathYear = Number.isInteger(year) && year > 0 && year <= 9999 ? year : null;
    const deathDate = normalizeDeathDate(member.death_date);
    const livingStatus = member.is_living ?? member.living_status ?? member.life_status ?? member.status;
    const isLiving = normalizeLivingStatus(livingStatus, deathYear, deathDate);
    return {
        temporary_id: temporaryId,
        full_name: normalizeText(member.full_name || member.name, 255),
        gender: normalizeGender(member.gender),
        birth_year: Number(member.birth_year) || null, // Number(null) = 0: thiếu năm thì để null, không phải năm 0
        is_living: isLiving,
        death_year: isLiving === 1 ? null : deathYear,
        birth_date: validIsoDate(member.birth_date),
        death_date: isLiving === 1 ? null : deathDate,
        hometown: normalizeText(member.hometown, 255),
        note: normalizeText(member.note, 1000),
        confidence: Math.max(0, Math.min(Number(member.confidence || 0.85), 1)),
    };
}

function normalizeGenealogyExtractResult(result, inputSource) {
    const output = emptyGenealogyExtractResult();
    const rawMembers = Array.isArray(result?.members) ? result.members : [];
    const idMap = new Map();

    rawMembers.forEach((member, index) => {
        if (!member || typeof member !== 'object') return;
        const normalized = normalizeGenealogyMember(member, index + 1);
        if (!normalized.full_name) return;
        idMap.set(String(member.temporary_id || member.id || normalized.temporary_id), normalized.temporary_id);
        idMap.set(normalized.temporary_id, normalized.temporary_id);
        output.members.push(normalized);
    });

    const memberIds = new Set(output.members.map((member) => member.temporary_id));
    const rawRelationships = Array.isArray(result?.relationships) ? result.relationships : [];
    rawRelationships.forEach((relation) => {
        if (!relation || typeof relation !== 'object') return;
        const type = normalizeText(relation.type, 40);
        if (type === 'parent_child') {
            const parent = idMap.get(String(relation.parent || relation.from || ''));
            const child = idMap.get(String(relation.child || relation.to || ''));
            if (!parent || !child || !memberIds.has(parent) || !memberIds.has(child)) return;
            output.relationships.push({
                type: 'parent_child',
                parent,
                child,
                confidence: Math.max(0, Math.min(Number(relation.confidence || 0.85), 1)),
                evidence: normalizeText(relation.evidence, 1000),
            });
        } else if (type === 'spouse') {
            const from = idMap.get(String(relation.from || relation.person1 || relation.husband || ''));
            const to = idMap.get(String(relation.to || relation.person2 || relation.wife || ''));
            if (!from || !to || !memberIds.has(from) || !memberIds.has(to)) return;
            output.relationships.push({
                type: 'spouse',
                from,
                to,
                confidence: Math.max(0, Math.min(Number(relation.confidence || 0.85), 1)),
                evidence: normalizeText(relation.evidence, 1000),
            });
        }
    });

    output.uncertain_items = Array.isArray(result?.uncertain_items) ? result.uncertain_items.slice(0, 20) : [];
    output.warnings = Array.isArray(result?.warnings) ? result.warnings.slice(0, 20) : [];

    if (inputSource === 'voice_transcript') {
        appendWarning(output, 'voice_transcript_review_required', 'Dữ liệu từ transcript giọng nói cần được kiểm tra lại.', []);
    }

    output.summary = {
        total_members_detected: output.members.length,
        total_relationships_detected: output.relationships.length,
        needs_human_review: true,
    };
    return output;
}

function buildGenealogyPrompt() {
    return `Bạn là AI Genealogy Data Assistant cho hệ thống quản lý gia phả.
Nhiệm vụ: trích xuất dữ liệu có cấu trúc từ mô tả gia đình.
Không ghi database. Không tự bịa người hoặc quan hệ không có trong input.

Chỉ trả JSON đúng schema:
{
  "members": [
    {
      "temporary_id": "p1",
      "full_name": "Nguyễn Văn A",
      "gender": "male hoặc female hoặc null",
      "is_living": null,
      "birth_year": null,
      "death_year": null,
      "birth_date": null,
      "death_date": null,
      "hometown": null,
      "note": null,
      "confidence": 0.9
    }
  ],
  "relationships": [
    {"type": "parent_child", "parent": "p1", "child": "p2", "confidence": 0.9, "evidence": "..."},
    {"type": "spouse", "from": "p1", "to": "p3", "confidence": 0.9, "evidence": "..."}
  ],
  "uncertain_items": [],
  "warnings": []
}

Quan hệ hợp lệ chỉ gồm parent_child và spouse.
is_living là 1 khi văn bản nói rõ còn sống, 0 khi nói đã mất hoặc ghi năm/ngày mất, và null khi chưa rõ.
Nếu không chắc, đưa vào uncertain_items hoặc warnings.`;
}

module.exports = { emptyGenealogyExtractResult, appendWarning, normalizeGenealogyExtractResult, buildGenealogyPrompt };
