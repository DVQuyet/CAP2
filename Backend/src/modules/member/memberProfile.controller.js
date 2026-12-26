const db = require("../../config/db");
const { normalizeMediaId, extractMediaIdFromUrl } = require("../../shared/utils/media");
const { applyMarriageToDraft } = require("../genealogy/familyRelation.service");
const {
  RelationDraft,
  RelationError,
  evaluateAndCommit,
  readOverrideOptions,
  relationResultPayload,
  withRelationTransaction,
} = require("../genealogy/relationCommand.service");
const { normalizeEmail } = require("../invitations/invitation.service");
const { ensureProfileCompletedColumn } = require("../../shared/utils/profileCompletion");
const { can, isMember } = require("../../config/permissions");
const {
  buildDisplayNameFromParts,
  getAccountContext,
  parseNullableId,
  parseChildrenIds,
  ensurePeopleExist,
  getOwnedFamilyRelations,
  buildProfilePayload,
} = require("./memberAccount.helpers");
const { notifyManagersAboutPendingApproval } = require("./memberRealtime.helpers");
const { checkEmailChange, finishEmailChange, setLoginEmail } = require("./memberEmailChange.service");
const { disconnectAccountSockets } = require("../../shared/utils/realtime");
const { emitTreeUpdated } = require("../../socket/treeRealtime");

// Những ô của hồ sơ có mặt trên cây; chỉ đổi email thì cây không đổi.
const TREE_PROFILE_FIELDS = ["surname", "middle_name", "first_name", "hometown", "generation"];

exports.getProfile = async (req, res) => {
  try {
    await ensureProfileCompletedColumn();
    const context = await getAccountContext(req.user.id);
    if (!context) {
      return res.status(404).json({ success: false, message: "Không tìm thấy tài khoản" });
    }
    const relations = await getOwnedFamilyRelations(context.person_id, req.user);
    return res.json({
      success: true,
      profile: buildProfilePayload(context, relations),
      clan: {
        clan_id: context.clan_id,
        clan_name: context.clan_name,
        history: context.clan_history,
        hall_address: context.clan_hall_address,
      },
    });
  } catch (error) {
    console.error("getProfile error:", error);
    return res.status(500).json({ success: false, message: "Không tải được hồ sơ" });
  }
};

async function updatePersonFields(connection, body, context, user) {
  const fields = {};
  for (const key of ["surname", "middle_name", "first_name"]) {
    if (body[key] != null) fields[key] = String(body[key]).trim();
  }
  if (Object.keys(fields).length) {
    const name = { ...context, ...fields };
    fields.display_name = buildDisplayNameFromParts(name.surname, name.middle_name, name.first_name)
      || (context.display_name || "").trim();
  }
  if (body.hometown != null) fields.hometown = String(body.hometown).trim();
  if (can(user, "tree.editAll") && String(body.generation ?? "").trim() && Number.isFinite(Number(body.generation))) {
    fields.generation = Number(body.generation);
  }
  const assignments = Object.keys(fields).map(key => `${key} = ?`);
  if (assignments.length) {
    await connection.query(`UPDATE people SET ${assignments.join(", ")} WHERE id = ?`, [...Object.values(fields), context.person_id]);
  }
}

// Email, hồ sơ và quan hệ ghi cùng một transaction: quan hệ bị từ chối thì hai phần kia cũng không đổi.
function saveProfile(user, context, body, relationBody) {
  return withRelationTransaction(null, async (conn) => {
    const email = normalizeEmail(body.email);
    if (email && email !== normalizeEmail(context.account_email)) {
      await setLoginEmail(conn, user.id, email);
    }
    await updatePersonFields(conn, body, context, user);
    if (!relationBody) return;
    // Quan hệ gia đình đi qua cùng bộ kiểm tra như cây gia phả.
    const draft = await RelationDraft.load(conn, context.clan_id);
    applyMarriageToDraft(draft, { person_id: context.person_id }, relationBody);
    await evaluateAndCommit(draft, readOverrideOptions(body, user, "all"), "update_profile");
  });
}

exports.updateProfile = async (req, res) => {
  try {
    await ensureProfileCompletedColumn();
    const accountId = req.user.id;
    const { email, family_id, spouse_id, children_ids } = req.body;
    const [hasFamilyField, hasSpouseField, hasChildrenField] = ["family_id", "spouse_id", "children_ids"].map((key) => Object.hasOwn(req.body, key));
    const context = await getAccountContext(accountId);
    if (!context) {
      return res.status(404).json({ success: false, message: "Không tìm thấy tài khoản" });
    }
    if (!context.person_id) {
      return res.status(400).json({ success: false, message: "Tài khoản chưa liên kết person" });
    }

    if ((hasFamilyField || hasSpouseField || hasChildrenField) && isMember(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Quan hệ gia đình không được chỉnh sửa từ hồ sơ thành viên. Hãy dùng temporary edit key tại trang cây gia phả hoặc liên hệ manager.",
      });
    }

    const familyIdInput = parseNullableId(family_id);
    const spouseId = parseNullableId(spouse_id);
    const childrenIds = parseChildrenIds(children_ids);
    const relationIdsToValidate = [spouseId, ...childrenIds].filter((v) => v !== null);
    const allRelationsOk = await ensurePeopleExist(relationIdsToValidate);
    if (!allRelationsOk) {
      return res.status(400).json({ success: false, message: "Một hoặc nhiều ID quan hệ không tồn tại trong bảng people" });
    }

    const nextEmail = normalizeEmail(email);
    const emailChanged = Boolean(nextEmail) && nextEmail !== normalizeEmail(context.account_email);
    const refusal = emailChanged && await checkEmailChange(accountId, nextEmail, req.body.current_password);
    if (refusal) return res.status(refusal.status).json(refusal.body);

    let relationBody = null;
    if (hasFamilyField || hasSpouseField || hasChildrenField) {
      if (!context.clan_id) {
        return res.status(400).json({
          success: false,
          message: "Tài khoản chưa liên kết dòng họ nên chưa thể khai báo quan hệ vợ/chồng/con",
        });
      }
      relationBody = {};
      if (hasFamilyField) relationBody.family_id = familyIdInput;
      if (hasSpouseField) relationBody.spouse_id = spouseId;
      if (hasChildrenField) relationBody.children_ids = childrenIds;
    }
    await saveProfile(req.user, context, req.body, relationBody);
    if (context.clan_id && (relationBody || TREE_PROFILE_FIELDS.some((key) => req.body[key] != null))) {
      emitTreeUpdated(req, context.clan_id, { action: "person_updated", person_id: context.person_id });
    }
    // Bỏ trạng thái tài khoản đang nhớ đệm (trong finishEmailChange) rồi mới ngắt socket, để socket nối lại bằng token cũ bị từ chối.
    const token = emailChanged ? await finishEmailChange(req.user, context.account_email, nextEmail) : null;
    if (emailChanged) disconnectAccountSockets(req, accountId);
    return await sendUpdatedProfile(accountId, req.user, res, token);
  } catch (error) {
    if (error instanceof RelationError) {
      return res.status(error.status).json(relationResultPayload(error.relationResult));
    }
    if (error?.code === "ER_DUP_ENTRY") {
      return res.status(400).json({ success: false, message: "Email đã được tài khoản khác sử dụng" });
    }
    console.error("updateProfile error:", error);
    return res.status(500).json({ success: false, message: "Lỗi cập nhật thông tin" });
  }
};

async function sendUpdatedProfile(accountId, user, res, token) {
  const fresh = await getAccountContext(accountId);
  const relations = await getOwnedFamilyRelations(fresh.person_id, user);
  return res.json({
    success: true,
    message: "Cập nhật thông tin thành công", ...(token && { token }),
    profile: {
      account_id: fresh.account_id, person_id: fresh.person_id, role_id: fresh.role_id,
      status: fresh.status, profile_completed: Number(fresh.profile_completed || 0),
      email: fresh.account_email, display_name: fresh.display_name,
      surname: fresh.surname, middle_name: fresh.middle_name, first_name: fresh.first_name,
      hometown: fresh.hometown, generation: fresh.generation,
      family_id: relations.family_id, spouse_id: relations.spouse_id, children_ids: relations.children_ids,
    },
  });
}

exports.proposeProfileUpdate = async (req, res) => {
  try {
    const accountId = req.user.id;
    const { bio, avatar_url, avatar_media_id } = req.body;

    const context = await getAccountContext(accountId);
    if (!context || !context.person_id) {
      return res.status(400).json({
        success: false,
        message: "Tài khoản chưa liên kết hồ sơ",
      });
    }

    const pendingBio = bio !== undefined && bio !== null ? String(bio).trim() : null;
    const pendingAvatarUrl =
      avatar_url !== undefined && avatar_url !== null ? String(avatar_url).trim() : null;
    const pendingAvatarMediaId =
      normalizeMediaId(avatar_media_id) || extractMediaIdFromUrl(pendingAvatarUrl);

    // Phần không gửi lần này thì giữ bản đang chờ duyệt; bản đã bị từ chối thì không đưa vào lại.
    const sendsBio = pendingBio !== null;
    const sendsAvatar = pendingAvatarUrl !== null || pendingAvatarMediaId !== null;

    if (!sendsBio && !sendsAvatar) {
      return res.status(400).json({
        success: false,
        message: "Không có dữ liệu cập nhật",
      });
    }

    const roleId = Number(req.user?.role_id || context.role_id);

    if (can({ role_id: roleId }, 'content.autoApprove')) {
      await db.query(
        `UPDATE people
         SET bio = COALESCE(?, bio),
             avatar_url = COALESCE(?, avatar_url),
             avatar_media_id = CASE WHEN ? THEN ? ELSE avatar_media_id END,
             pending_bio = NULL,
             pending_avatar_url = NULL,
             pending_avatar_media_id = NULL,
             moderation_status = 'none',
             moderation_reason = NULL
         WHERE id = ?`,
        [pendingBio, pendingAvatarUrl, sendsAvatar, pendingAvatarMediaId, context.person_id]
      );
      // Ảnh và tiểu sử được áp dụng ngay nên thẻ trên cây đổi; bản chờ duyệt thì chưa đổi gì trên cây.
      if (context.clan_id) emitTreeUpdated(req, context.clan_id, { action: "person_updated", person_id: context.person_id });

      return res.json({
        success: true,
        message: "Đã cập nhật hồ sơ thành công.",
      });
    }

    await db.query(
      `UPDATE people
       SET pending_bio = CASE WHEN ? THEN ? WHEN moderation_status = 'pending' THEN pending_bio END,
           pending_avatar_url = CASE WHEN ? THEN ? WHEN moderation_status = 'pending' THEN pending_avatar_url END,
           pending_avatar_media_id = CASE WHEN ? THEN ? WHEN moderation_status = 'pending' THEN pending_avatar_media_id END,
           moderation_status = 'pending',
           moderation_reason = NULL
       WHERE id = ?`,
      [sendsBio, pendingBio, sendsAvatar, pendingAvatarUrl, sendsAvatar, pendingAvatarMediaId, context.person_id]
    );

    await notifyManagersAboutPendingApproval(req, {
      clanId: context.clan_id,
      relatedType: "profile",
      relatedId: context.person_id,
      title: "Có hồ sơ chờ duyệt",
      message: `${context.display_name || "Một thành viên"} vừa gửi yêu cầu cập nhật hồ sơ.`,
    });

    return res.json({
      success: true,
      message: "Đã gửi yêu cầu cập nhật, vui lòng đợi quản lý phê duyệt.",
    });
  } catch (error) {
    console.error("proposeProfileUpdate error:", error);
    return res.status(500).json({
      success: false,
      message: "Lỗi gửi yêu cầu cập nhật hồ sơ",
    });
  }
};
