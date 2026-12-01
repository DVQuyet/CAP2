import { canModifyClanContent } from "../../../shared/utils/clanContentPermissions.js";

export function canModifyPost(actor, post) {
  if (typeof post?.can_modify === "boolean") return post.can_modify;
  return Boolean(post) && canModifyClanContent(actor, post.author_id, post.clan_id ?? actor?.clanId);
}
