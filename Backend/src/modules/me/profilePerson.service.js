const repository = require("./me.repository");

async function resolveInviteGeneration(connection, accountId, clanId, user) {
  const tokenGeneration = Number(user?.invite_generation);
  const sameClan = !user?.invite_clan_id || Number(user.invite_clan_id) === Number(clanId);
  if (sameClan && Number.isInteger(tokenGeneration) && tokenGeneration > 0) return tokenGeneration;
  const generation = Number(await repository.findInviteGeneration(connection, accountId, clanId));
  return Number.isInteger(generation) && generation > 0 ? generation : null;
}

async function saveProfilePerson(connection, account, clanId, fields, user) {
  if (account.person_id) {
    // updateProfilePerson chỉ trả id. Đọc kết quả UPDATE trên cùng kết nối, không truy vấn thêm.
    let changed = false;
    const personId = await repository.updateProfilePerson({
      async query(...args) {
        const result = await connection.query(...args);
        const write = result[0];
        changed = (write.changedRows ?? write.affectedRows) > 0;
        return result;
      },
    }, account, fields);
    return { personId, changed };
  }

  const generation = await resolveInviteGeneration(connection, account.id, clanId, user);
  const personId = await repository.createProfilePerson(connection, account, clanId, fields, generation);
  return { personId, changed: Boolean(personId) };
}

module.exports = { saveProfilePerson };
