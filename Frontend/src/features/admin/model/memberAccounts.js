import { accountMatchesSearch } from "../utils/accountSearch.js";
import { normalizeSearchText } from "../../../shared/utils/searchText.js";

export const emptyForm = {
  account_id: null,
  email: "",
  password: "",
  display_name: "",
  surname: "",
  middle_name: "",
  first_name: "",
  role_id: "3",
  status: "active",
  clan_id: "",
};

export const roleLabel = (roleId, t) => {
  const id = Number(roleId);
  if (id === 1) return t("admin.accounts.roles.admin");
  if (id === 2) return t("admin.accounts.roles.manager");
  return t("admin.accounts.roles.member");
};

export const statusLabel = (status, t) => {
  if (status === "active") return t("common.active");
  if (status === "pending") return t("common.pending");
  if (status === "rejected") return t("common.rejected");
  return status || "N/A";
};

export const FOLDERS_PER_PAGE = 20;
export const ACCOUNTS_PER_PAGE = 10;

export const isAdminAccount = (account) => Number(account.role_id) === 1;

export function getPagination(currentPage, totalItems, itemsPerPage) {
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  if (totalPages <= 1) return null;

  let startPage = Math.max(1, currentPage - 2);
  let endPage = Math.min(totalPages, startPage + 4);

  if (endPage - startPage < 4) {
    startPage = Math.max(1, endPage - 4);
  }

  const pages = [];
  for (let i = startPage; i <= endPage; i++) {
    pages.push(i);
  }

  return { totalPages, pages };
}

export function getClanCards(accounts, clans, t) {
  const countMap = new Map();
  let normalAccountCount = 0;
  let adminAccountCount = 0;

  accounts.forEach((a) => {
    if (isAdminAccount(a)) {
      adminAccountCount += 1;
      return;
    }

    normalAccountCount += 1;
    const key = a.clan_id ? String(a.clan_id) : "none";
    countMap.set(key, (countMap.get(key) || 0) + 1);
  });

  return [
    { id: "admin", clan_name: t("admin.accounts.folders.adminFolder"), member_count: adminAccountCount, is_admin_folder: true },
    { id: "all", clan_name: t("admin.accounts.folders.allFolder"), member_count: normalAccountCount },
    ...clans.map((c) => ({ ...c, member_count: countMap.get(String(c.id)) || 0 })),
    { id: "none", clan_name: t("admin.accounts.folders.noneFolder"), member_count: countMap.get("none") || 0 },
  ];
}

export function filterClanCards(clanCards, clanSearchTerm) {
  const q = normalizeSearchText(clanSearchTerm);
  if (!q) return clanCards;
  return clanCards.filter((clan) =>
    normalizeSearchText(clan.clan_name).includes(q) || String(clan.member_count || 0).includes(q)
  );
}

export function paginateClanCards(filteredClanCards, currentFolderPage) {
  const start = (currentFolderPage - 1) * FOLDERS_PER_PAGE;
  return filteredClanCards.slice(start, start + FOLDERS_PER_PAGE);
}

export function filterAccounts(accounts, searchTerm, filterRole, selectedClan, t) {
  const q = normalizeSearchText(searchTerm);
  return accounts.filter((a) => {
    const matchesSearch = accountMatchesSearch(a, q, t);
    const matchesRole = filterRole === "all" || String(a.role_id) === filterRole;
    const matchesClan =
      selectedClan === "admin"
        ? isAdminAccount(a)
        : !isAdminAccount(a) && (
            selectedClan === "all" || selectedClan === null ||
            (selectedClan === "none" ? !a.clan_id : String(a.clan_id) === String(selectedClan))
          );
    return matchesSearch && matchesRole && matchesClan;
  });
}

export function paginateAccounts(filteredAccounts, currentAccountPage) {
  const start = (currentAccountPage - 1) * ACCOUNTS_PER_PAGE;
  return filteredAccounts.slice(start, start + ACCOUNTS_PER_PAGE);
}

export function getSelectedClanName(clanCards, selectedClan, t) {
  const selectedClanName = clanCards.find((c) => String(c.id) === String(selectedClan))?.clan_name || t("admin.accounts.folders.allFolder");
  return selectedClanName;
}
