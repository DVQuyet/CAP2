const { lifeStatus } = require('./dates');
const { DEFAULT_POLICY } = require('./lineage');

const SEVERITY_RANK = { error: 4, legal: 3, warning: 2, notice: 1 };

const labelOf = (person) => {
    if (!person) return 'Thành viên';
    const display = String(person.display_name || '').trim();
    if (display) return display;
    const parts = [person.surname, person.middle_name, person.first_name]
        .map((value) => String(value || '').trim())
        .filter(Boolean);
    return parts.join(' ') || `Thành viên #${person.id}`;
};

const issueKey = (issue) => {
    const ids = [...new Set((issue.personIds || []).map(Number))].sort((a, b) => a - b).join(',');
    return `${issue.code}:${ids}:${issue.familyId || ''}`;
};

const isPaperSource = (row) => String(row?.source_type || '').toLowerCase() === 'paper_genealogy';

const yearStartDay = (year) => Math.floor(Date.UTC(year, 0, 1) / 86400000);

// Bối cảnh lịch sử: có nguồn gia phả giấy, hoặc mọi người liên quan đã mất/không rõ, hoặc sự việc trước mốc luật.
const isHistoricalContext = (graph, { personIds = [], familyIds = [], eventDate = null, policy = DEFAULT_POLICY, now = new Date() }) => {
    const people = personIds.map((id) => graph.person(id)).filter(Boolean);
    const families = familyIds.map((id) => graph.family(id)).filter(Boolean);
    if (people.some(isPaperSource) || families.some(isPaperSource)) return true;
    if (people.length && people.every((person) => lifeStatus(person, now) !== 'living')) return true;
    if (eventDate && eventDate.end < yearStartDay(policy.marriageLawYear)) return true;
    return false;
};

class IssueCollector {
    constructor(graph, policy, now) {
        this.graph = graph;
        this.policy = policy;
        this.now = now;
        this.issues = new Map();
    }

    add(issue) {
        const normalized = {
            ...issue,
            personIds: [...new Set((issue.personIds || []).map(Number).filter(Boolean))],
            familyId: issue.familyId ? Number(issue.familyId) : null,
        };
        if (normalized.severity === 'legal') {
            normalized.historical = isHistoricalContext(this.graph, {
                personIds: normalized.personIds,
                familyIds: normalized.familyId ? [normalized.familyId] : [],
                eventDate: issue.eventDate || null,
                policy: this.policy,
                now: this.now,
            });
        }
        delete normalized.eventDate;
        const key = issueKey(normalized);
        const existing = this.issues.get(key);
        if (!existing || SEVERITY_RANK[normalized.severity] > SEVERITY_RANK[existing.severity]) {
            this.issues.set(key, normalized);
        }
    }

    list() {
        return [...this.issues.values()];
    }
}

// Lỗi ngày tháng: nếu một trong các ngày chỉ là ước lượng thì hạ xuống cảnh báo.
const dateSeverity = (...dates) => (dates.some((date) => date?.uncertain) ? 'warning' : 'error');

// Các vấn đề mới phát sinh sau thay đổi (bỏ qua vấn đề đã có từ trước để không chặn các sửa đổi không liên quan).
const diffIssues = (before = [], after = []) => {
    const previous = new Map(before.map((issue) => [issueKey(issue), issue]));
    return after.filter((issue) => {
        const old = previous.get(issueKey(issue));
        return !old || SEVERITY_RANK[issue.severity] > SEVERITY_RANK[old.severity];
    });
};

// Phân loại vấn đề thành: chặn / cần xác nhận / thông báo.
// options.allowSensitive: người có quyền quản lý được ghi quan hệ nhạy cảm của người còn sống (vợ lẽ, chung sống).
const classifyIssues = (issues = [], { allowSensitive = false } = {}) => {
    const blocking = [];
    const confirm = [];
    const notices = [];
    for (const issue of issues) {
        if (issue.severity === 'error') blocking.push(issue);
        else if (issue.severity === 'legal') {
            if (issue.historical) confirm.push(issue);
            else if (issue.sensitiveAllowed && allowSensitive) confirm.push({ ...issue, sensitive: true });
            else blocking.push({ ...issue, strict: true });
        } else if (issue.severity === 'warning') confirm.push(issue);
        else notices.push(issue);
    }
    return { blocking, confirm, notices };
};

module.exports = {
    SEVERITY_RANK,
    issueKey,
    isHistoricalContext,
    IssueCollector,
    diffIssues,
    classifyIssues,
    labelOf,
    dateSeverity,
};
