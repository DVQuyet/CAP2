import { canModifyClanContent } from "../../../shared/utils/clanContentPermissions.js";

export function canModifyPost(actor, post) {
  // GET /posts/general chỉ trả bài cùng dòng họ, và hiện không trả clan_id hoặc author_id.
  return Boolean(post) && canModifyClanContent(actor, post.author_id, post.clan_id ?? actor?.clanId);
}
