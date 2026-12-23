const { getAccountContext } = require("./memberAccount.helpers");
const { findClanReaders } = require("./memberMemory.repository");

async function listMemoryReaders(accountId) {
  const context = await getAccountContext(accountId);
  return context?.clan_id ? findClanReaders(context.clan_id) : null;
}

module.exports = { listMemoryReaders };
