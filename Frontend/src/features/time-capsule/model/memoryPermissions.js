import { canModifyClanContent } from "../../../shared/utils/clanContentPermissions.js";

export function canModifyMemory(actor, memory) {
  return Boolean(memory) && canModifyClanContent(actor, memory.author_account_id, memory.clan_id);
}
