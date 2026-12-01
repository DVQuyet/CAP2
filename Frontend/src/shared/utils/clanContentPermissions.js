export function canModifyClanContent(actor, authorId, clanId) {
  const account = Number(actor?.accountId);
  const role = Number(actor?.roleId);
  const actorClan = Number(actor?.clanId);
  if (!Number.isSafeInteger(account) || account <= 0 || ![1, 2, 3].includes(role)) return false;
  return account === Number(authorId) || role === 1 ||
    (role === 2 && actorClan > 0 && actorClan === Number(clanId));
}
