// Phiên đăng nhập cấp ngay sau khi nhận lời mời.
const jwt = require("jsonwebtoken");
const { getJwtSecret } = require("../../config/jwt");
const { getRoleName } = require("../../config/roles");

function signAuthToken(account) {
  const secret = getJwtSecret();
  const roleName = getRoleName(account.role_id);

  return jwt.sign(
    {
      id: account.id,
      account_id: account.id,
      person_id: account.person_id || null,
      role_id: account.role_id,
      role_name: roleName,
      role: roleName,
      email: account.email,
      profile_completed: Number(account.profile_completed || 0),
      invite_clan_id: account.invite_clan_id || null,
      invite_generation: account.invite_generation || null,
    },
    secret,
    { expiresIn: "24h" }
  );
}

function buildAuthUser(account) {
  const roleName = getRoleName(account.role_id);
  return {
    id: account.id,
    account_id: account.id,
    person_id: account.person_id || null,
    role_id: account.role_id,
    role_name: roleName,
    role: roleName,
    status: account.status,
    email: account.email,
    name: account.display_name || account.email,
    profile_completed: Number(account.profile_completed || 0),
    invite_generation: account.invite_generation || null,
  };
}

module.exports = { signAuthToken, buildAuthUser };
