// Luật kiểm tra quan hệ gia phả theo 3 mức:
//  - 'error'   : không thể xảy ra (vô lý) -> chặn.
//  - 'legal'   : trái Luật HN&GĐ 2014 nhưng có thể đã xảy ra -> dữ liệu lịch sử: xác nhận; người còn sống: chặn.
//  - 'warning' : bất thường về sinh học/thời gian -> cần xác nhận.
//  - 'notice'  : phong tục / gợi ý -> chỉ thông báo.
// Ngày "ước lượng" (chưa kiểm chứng) hạ lỗi ngày tháng xuống thành cảnh báo.
const { DEFAULT_POLICY, computeLineage, computeGenerations } = require('./lineage');
const {
    SEVERITY_RANK,
    issueKey,
    isHistoricalContext,
    IssueCollector,
    diffIssues,
    classifyIssues,
    labelOf,
} = require('./relationIssues');
const { checkPerson, checkChildLink } = require('./parentChildRules');
const { checkFamily, checkSpouseGenerations, unionInterval } = require('./marriageRules');

// Kiểm tra đồ thị. scope = { personIds, familyIds } để chỉ xét phần bị ảnh hưởng; bỏ trống = kiểm tra toàn cây.
const validateGraph = (graph, { policy = DEFAULT_POLICY, now = new Date(), scope = null } = {}) => {
    const collector = new IssueCollector(graph, policy, now);
    const personScope = scope?.personIds ? new Set([...scope.personIds].map(Number)) : null;
    const familyScope = scope?.familyIds ? new Set([...scope.familyIds].map(Number)) : null;

    const familiesToCheck = new Set();
    const familyIdsOf = (personId) => [...graph.unionIds(personId), ...graph.parentLinks(personId).map((link) => link.familyId)];
    if (!scope) {
        graph.families.forEach((_, id) => familiesToCheck.add(id));
    } else {
        (familyScope || new Set()).forEach((id) => familiesToCheck.add(id));
        (personScope || new Set()).forEach((personId) => familyIdsOf(personId).forEach((id) => familiesToCheck.add(id)));
    }

    for (const person of graph.people.values()) {
        // Phạm vi chỉ có familyIds: xét vợ/chồng và con của các gia đình đó.
        const inScope = personScope ? personScope.has(person.id) : !scope || familyIdsOf(person.id).some((id) => familiesToCheck.has(id));
        if (inScope) checkPerson(collector, person);
    }

    for (const [familyId, links] of graph.childLinksByFamily.entries()) {
        for (const link of links) {
            const inScope = !scope || familiesToCheck.has(familyId) || personScope?.has(link.personId);
            if (inScope && graph.hasPerson(link.personId)) checkChildLink(collector, link);
        }
    }

    const lineage = computeLineage(graph, policy);
    const generations = computeGenerations(graph, policy, lineage);
    for (const familyId of familiesToCheck) {
        const family = graph.family(familyId);
        if (!family) continue;
        checkFamily(collector, family);
        checkSpouseGenerations(collector, family, generations);
    }

    return collector.list();
};

module.exports = {
    SEVERITY_RANK,
    issueKey,
    isHistoricalContext,
    validateGraph,
    diffIssues,
    classifyIssues,
    labelOf,
    unionInterval,
};
