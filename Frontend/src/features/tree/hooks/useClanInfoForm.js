import { useState } from "react";
import useDismissable from "../../../shared/hooks/useDismissable";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { updateManagerClanInfo } from "../api";

// Form "Thông tin dòng họ" của trang cây (quản lý).
export function useClanInfoForm({ clan, setTree, loadTree, t }) {
  const [isClanInfoOpen, setIsClanInfoOpen] = useState(false);
  const [clanForm, setClanForm] = useState({ clan_name: "", history: "", hall_address: "" });
  const { requestClose, backdropProps } = useDismissable();
  // Ảnh chụp form thông tin dòng họ lúc mở để biết đã sửa chưa.
  const [initialClanForm, setInitialClanForm] = useState("");
  const isClanFormDirty = JSON.stringify(clanForm) !== initialClanForm;
  const closeClanInfo = () => setIsClanInfoOpen(false);
  const [clanSaving, setClanSaving] = useState(false);
  const [clanMessage, setClanMessage] = useState("");
  const [clanError, setClanError] = useState("");

  // Nạp lại form thông tin dòng họ khi dữ liệu dòng họ đổi (điều chỉnh state lúc render thay cho effect).
  const clanFormSource = JSON.stringify([clan?.id, clan?.clan_name, clan?.history, clan?.hall_address]);
  const [syncedClanFormSource, setSyncedClanFormSource] = useState(null);
  if (syncedClanFormSource !== clanFormSource) {
    setSyncedClanFormSource(clanFormSource);
    setClanForm({
      clan_name: clan?.clan_name || "",
      history: clan?.history || "",
      hall_address: clan?.hall_address || "",
    });
  }

  const openClanInfo = () => {
    const nextForm = {
      clan_name: clan?.clan_name || "",
      history: clan?.history || "",
      hall_address: clan?.hall_address || "",
    };
    setClanError("");
    setClanMessage("");
    setInitialClanForm(JSON.stringify(nextForm));
    setClanForm(nextForm);
    setIsClanInfoOpen(true);
  };

  const handleClanFormChange = (field, value) => {
    setClanForm((current) => ({ ...current, [field]: value }));
  };

  const saveClanInfo = async (event) => {
    event.preventDefault();
    setClanSaving(true);
    setClanError("");
    setClanMessage("");
    try {
      const response = await updateManagerClanInfo({ ...clanForm, clan_id: clan?.id });
      setTree((current) => ({ ...current, clan: response?.clan || { ...current.clan, ...clanForm } }));
      setClanMessage(response?.message || t("tree.page.messages.saveClanSuccess"));
      loadTree();
    } catch (err) {
      setClanError(friendlyErrorMessage(err, t));
    } finally {
      setClanSaving(false);
    }
  };

  return {
    isClanInfoOpen, clanForm, clanSaving, clanMessage, clanError, isClanFormDirty,
    openClanInfo, closeClanInfo, requestClose, backdropProps, handleClanFormChange, saveClanInfo,
  };
}
