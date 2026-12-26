const jwt = require("jsonwebtoken");
const { getJwtSecret } = require("../../config/jwt");
const { getRoleName } = require("../../config/roles");

function signSocialRegistrationToken({ provider, providerId, email, fullName, avatarUrl, invite, invitationId }) {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      type: "social_registration",
      provider,
      providerId,
      email,
      fullName: fullName || "",
      avatarUrl: avatarUrl || "",
      invite: invite || null,
      invitationId,
    },
    secret,
    { expiresIn: "15m" }
  );
}

function signSocialToken(account) {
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
      status: account.status,
      auth_status: account.status,
      family_id: account.clan_id || account.invite_clan_id || null,
      clan_id: account.clan_id || account.invite_clan_id || null,
      profile_completed: Number(account.profile_completed || 0),
      invite_clan_id: account.invite_clan_id || null,
      invite_generation: account.invite_generation || null,
    },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || "24h" }
  );
}

function buildSocialUser(account) {
  const roleName = getRoleName(account.role_id);
  return {
    id: account.id,
    account_id: account.id,
    person_id: account.person_id || null,
    role_id: account.role_id,
    role_name: roleName,
    role: roleName,
    status: account.status,
    auth_status: account.status,
    family_id: account.clan_id || account.invite_clan_id || null,
    clan_id: account.clan_id || account.invite_clan_id || null,
    email: account.email,
    name: account.display_name || account.email,
    display_name: account.display_name || "",
    avatar_url: account.avatar_url || null,
    profile_completed: Number(account.profile_completed || 0),
    invite_generation: account.invite_generation || null,
  };
}

function socialRegistration(profile, invitation) {
  const { provider, email, fullName, avatarUrl } = profile;
  const invite = invitation ? {
    clan_id: invitation.clan_id || null,
    role: invitation.role || null,
    generation: invitation.generation || null,
  } : null;
  return {
    requiresRegistration: true,
    socialRegistrationToken: signSocialRegistrationToken({ ...profile, invite, invitationId: invitation?.id }),
    profile: { email, fullName: fullName || "", avatarUrl: avatarUrl || "", provider },
    invite,
  };
}

module.exports = {
  signSocialToken,
  buildSocialUser,
  socialRegistration,
};
