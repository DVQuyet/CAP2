import { useCallback, useMemo, useState } from "react";
import { getMemberRelations, updateMemberRelations } from "../../../api/managerService";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import {
  emptyRelationForm, personOptionsFor, relationOptionsFor, selectFamily, toRelationForm, validateRelations,
} from "../model/accountRelations.js";

const shouldSuppressInlineRelationError = (error) => Boolean(error?.__centeredNoticeShown);

function useRelationOptions(members, relationAccountId, t) {
  const personOptions = useMemo(() => personOptionsFor(members, t), [members, t]);
  const memberOptions = useMemo(
    () => personOptions.filter((member) => member.accountId),
    [personOptions]
  );

  const selectedRelationMember = useMemo(
    () =>
      members.find((member) => member.account_id && String(member.account_id) === String(relationAccountId)) ||
      null,
    [members, relationAccountId]
  );

  const relationPersonOptions = useMemo(
    () => relationOptionsFor(personOptions, selectedRelationMember),
    [personOptions, selectedRelationMember]
  );
  return { memberOptions, relationPersonOptions };
}

function useRelationDetails(t, setError) {
  const [relationForm, setRelationForm] = useState(emptyRelationForm);
  const [relationDetails, setRelationDetails] = useState(null);
  const [relationLoading, setRelationLoading] = useState(false);
  const [relationMessage, setRelationMessage] = useState("");

  const loadRelationDetails = useCallback(
    async (accountId, nextMessage = t("manager.accounts.messages.loadRelationSuccess")) => {
      if (!accountId) {
        setRelationForm(emptyRelationForm);
        setRelationDetails(null);
        setRelationMessage("");
        return;
      }

      setRelationLoading(true);
      setRelationMessage("");
      setError("");

      try {
        const data = await getMemberRelations(accountId);
        setRelationDetails(data);
        setRelationForm(toRelationForm(data));
        setRelationMessage(nextMessage);
      } catch (err) {
        setRelationForm(emptyRelationForm);
        setRelationDetails(null);
        setError(friendlyErrorMessage(err, t));
      } finally {
        setRelationLoading(false);
      }
    },
    [t, setError]
  );

  const updateRelationField = (event) => {
    const { name, value } = event.target;
    if (name === "family_id") {
      const family = (relationDetails?.marriage?.families || []).find(
        (item) => String(item.family_id || item.id) === String(value)
      );
      setRelationForm((prev) => selectFamily(prev, family, value));
      return;
    }
    setRelationForm((prev) => ({ ...prev, [name]: value }));
  };

  const updateChildrenSelection = (event) => {
    const values = Array.from(event.target.selectedOptions, (option) => option.value);
    setRelationForm((prev) => ({ ...prev, children_ids: values.join(", ") }));
  };

  return {
    relationForm, relationDetails, relationLoading, relationMessage, setRelationMessage,
    loadRelationDetails, updateRelationField, updateChildrenSelection,
  };
}

export default function useAccountRelations(members, t, setError) {
  const [relationOpen, setRelationOpen] = useState(false);

  const [relationAccountId, setRelationAccountId] = useState("");
  const [relationSaving, setRelationSaving] = useState(false);
  const options = useRelationOptions(members, relationAccountId, t);
  const { setRelationMessage, loadRelationDetails, ...details } = useRelationDetails(t, setError);
  const { relationForm, relationDetails } = details;

  const selectRelationMember = (event) => {
    const accountId = event.target.value;
    setRelationAccountId(accountId);
    loadRelationDetails(accountId);
  };

  const saveRelations = async (event) => {
    event.preventDefault();

    const result = validateRelations(relationAccountId, relationForm, relationDetails, t);
    if ("message" in result) {
      setRelationMessage(result.message);
      return;
    }

    const { hasBloodline, shouldSaveMarriage } = result;
    setRelationSaving(true);
    setRelationMessage("");
    setError("");

    try {
      if (hasBloodline) {
        await updateMemberRelations(relationAccountId, {
          mode: "bloodline",
          parent_father_id: relationForm.parent_father_id || null,
          parent_mother_id: relationForm.parent_mother_id || null,
        });
      }

      if (shouldSaveMarriage) {
        await updateMemberRelations(relationAccountId, {
          mode: "marriage",
          family_id: relationForm.family_id || null,
          spouse_id: relationForm.spouse_id || null,
          children_ids: relationForm.children_ids,
        });
      }

      await loadRelationDetails(relationAccountId, t("manager.accounts.messages.saveRelationSuccess"));
    } catch (err) {
      if (!shouldSuppressInlineRelationError(err)) setError(friendlyErrorMessage(err, t));
    } finally {
      setRelationSaving(false);
    }
  };

  return {
    relationOpen, setRelationOpen, relationAccountId, relationSaving, selectRelationMember, saveRelations,
    ...options, ...details,
  };
}
