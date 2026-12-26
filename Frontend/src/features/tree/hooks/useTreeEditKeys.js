import { useCallback, useMemo, useState } from "react";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { normalizeSearchText } from "../../../shared/utils/searchText.js";
import { createTreeEditKeyAPI, getActiveTreeEditKeysAPI } from "../api";

const asList = (value) => (Array.isArray(value) ? value : []);
const byNewest = (a, b) => new Date(b.created_at || b.expires_at || 0).getTime() - new Date(a.created_at || a.expires_at || 0).getTime();

// Chọn thành viên được cấp khóa: tìm theo tên, chọn từng người hoặc cả danh sách đang lọc.
function useKeyMembers(people, t) {
  const [rawSelectedAccountIds, setSelectedMemberAccountIds] = useState([]);
  const [memberSearch, setMemberSearch] = useState("");

  const formatPersonName = useCallback(
    (person) =>
      person?.display_name ||
      [person?.surname, person?.middle_name, person?.first_name].filter(Boolean).join(" ").trim() ||
      t("tree.page.memberFallback"),
    [t],
  );

  const editableMembers = useMemo(
    () =>
      people.filter(
        (person) =>
          Number(person.account_id) > 0 &&
          Number(person.role_id) === 3 &&
          String(person.account_status || "").toLowerCase() === "active",
      ),
    [people],
  );

  const filteredEditableMembers = useMemo(() => {
    const keyword = normalizeSearchText(memberSearch);
    if (!keyword) return editableMembers;
    return editableMembers.filter((person) =>
      normalizeSearchText(`${formatPersonName(person)} ${person.account_id} ${person.account_email || ""}`).includes(keyword),
    );
  }, [editableMembers, memberSearch, formatPersonName]);

  // Chỉ giữ người còn sửa được (tính lúc render, không đồng bộ bằng effect).
  const selectedMemberAccountIds = useMemo(
    () => rawSelectedAccountIds.filter((accountId) => editableMembers.some((person) => Number(person.account_id) === Number(accountId))),
    [rawSelectedAccountIds, editableMembers],
  );

  const selectedCount = selectedMemberAccountIds.length;

  const toggleMemberSelection = (accountId) => {
    const id = Number(accountId);
    setSelectedMemberAccountIds((current) =>
      current.some((item) => Number(item) === id) ? current.filter((item) => Number(item) !== id) : [...current, id],
    );
  };

  const selectFilteredMembers = () => {
    const ids = filteredEditableMembers.map((person) => Number(person.account_id)).filter((id) => Number.isFinite(id));
    setSelectedMemberAccountIds((current) => [...new Set([...current, ...ids])]);
  };

  const clearSelectedMembers = () => setSelectedMemberAccountIds([]);

  return {
    memberSearch, setMemberSearch, editableMembers, filteredEditableMembers, selectedMemberAccountIds, selectedCount,
    formatPersonName, toggleMemberSelection, selectFilteredMembers, clearSelectedMembers,
  };
}

// Khóa sửa cây tạm thời: chọn thành viên, tạo khóa, danh sách khóa còn hiệu lực.
export function useTreeEditKeys(activeClanId, people, t) {
  const members = useKeyMembers(people, t);
  const { selectedMemberAccountIds } = members;
  const [isKeyPanelOpen, setIsKeyPanelOpen] = useState(false);
  const [keySaving, setKeySaving] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [generatedKeys, setGeneratedKeys] = useState([]);
  const [keyModalOpen, setKeyModalOpen] = useState(false);

  const fetchActiveKeys = useCallback(
    async () => asList((await getActiveTreeEditKeysAPI(activeClanId))?.keys).sort(byNewest),
    [activeClanId],
  );
  const {
    data: activeKeys, loading: activeKeysLoading, error: activeKeysError, reload: loadActiveKeys,
  } = useAsyncData(fetchActiveKeys, { initialData: [], enabled: Boolean(activeClanId) });
  const keyErrorText = keyError || (activeKeysError ? friendlyErrorMessage(activeKeysError, t) : "");

  const handleGenerateKey = async () => {
    if (!selectedMemberAccountIds.length) {
      setKeyError(t("tree.page.errors.selectMemberForKey"));
      return;
    }

    setKeySaving(true);
    setKeyError("");
    try {
      const response = await createTreeEditKeyAPI(selectedMemberAccountIds);
      const keys = (Array.isArray(response?.keys) ? response.keys : response?.key ? [response] : []).sort(byNewest);
      setGeneratedKeys(keys);
      setKeyModalOpen(true);
      loadActiveKeys();
    } catch (err) {
      setKeyError(friendlyErrorMessage(err, t));
    } finally {
      setKeySaving(false);
    }
  };

  const copyKey = async (key) => {
    if (!key) return;
    try {
      await navigator.clipboard.writeText(key);
    } catch {
      setKeyError(t("tree.page.errors.copyKey"));
    }
  };

  const copyGeneratedKeys = async () => {
    const text = generatedKeys
      .filter((item) => item?.key)
      .map((item) => `${item.member_name || t("tree.page.memberFallback")}: ${item.key}`)
      .join("\n");
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setKeyError(t("tree.page.errors.copyKeyList"));
    }
  };

  return {
    ...members, isKeyPanelOpen, setIsKeyPanelOpen, keySaving, keyErrorText, generatedKeys, keyModalOpen, setKeyModalOpen,
    activeKeys, activeKeysLoading, loadActiveKeys, handleGenerateKey, copyKey, copyGeneratedKeys,
  };
}
