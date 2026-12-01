import { canModifyClanContent } from "../../../shared/utils/clanContentPermissions.js";
export function canModifyMemory(actor, memory) {
  if (typeof memory?.can_modify === "boolean") return memory.can_modify;
  return Boolean(memory) && canModifyClanContent(actor, memory.author_account_id, memory.clan_id);
}
