const core = require('./core');
const repository = require('./genealogyAudit.repository');
const { publicIssue } = require('./relationCommand.service');

async function confirmedIssues(clanId, graph, policy) {
    const issues = core.validateGraph(graph, { policy });
    const keys = issues.map(issue => core.issueKey(issue));
    const confirmed = await repository.confirmedKeys(clanId, keys);
    return issues.map((issue, index) => ({
        ...publicIssue(issue), confirmed: confirmed.has(keys[index]),
    }));
}

module.exports = { confirmedIssues, listOverrides: repository.listOverrides };
