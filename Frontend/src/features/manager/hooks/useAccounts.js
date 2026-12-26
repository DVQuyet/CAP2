import { useMemo, useState } from "react";
import { createMember, getMemberDetail, getMembers, updateMemberByManager } from "../../../api/managerService";
import { getStoredUser } from "../../../shared/utils/auth";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import useAsyncData from "../../../shared/hooks/useAsyncData";
import {
  accountFieldValue, createAccountPayload, createPasswordError, editAccountPayload,
  editPasswordError, emptyCreateForm, emptyEditForm, toEditForm,
} from "../model/accountForms.js";
import { filterMembers, listGenerations, summarizeMembers } from "../model/accountList.js";

const fetchMemberRows = () => getMembers().then((rows) => (Array.isArray(rows) ? rows : []));

function useCreateAccount({ t, isAdmin, setSaving, setMessage, setError, loadMembers }) {
  const [createForm, setCreateForm] = useState(emptyCreateForm);
  const [createOpen, setCreateOpen] = useState(false);

  const updateCreateField = (event) => {
    const { name, value } = event.target;
    const nextValue = accountFieldValue(name, value);
    setCreateForm((prev) => ({ ...prev, [name]: nextValue }));
  };

  const submitCreate = async () => {
    const weakPassword = createPasswordError(createForm, t);
    if (weakPassword) { setError(weakPassword); return; }
    setSaving(true); setMessage(""); setError("");

    try {
      await createMember(createAccountPayload(createForm, isAdmin));
      setCreateForm(emptyCreateForm);
      setMessage(t("manager.accounts.messages.createSuccess"));
      setCreateOpen(false);
      await loadMembers();
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return { createForm, createOpen, setCreateOpen, updateCreateField, submitCreate };
}

function useEditAccount({ t, setSaving, setMessage, setError, loadMembers }) {
  const [editAccountId, setEditAccountId] = useState(null);
  const [editForm, setEditForm] = useState(emptyEditForm);

  const updateEditField = (event) => {
    const { name, value } = event.target;
    if (name === "is_living" && value === "1") {
      setEditForm((prev) => ({ ...prev, is_living: value, death_date: "" }));
      return;
    }

    const nextValue = accountFieldValue(name, value);
    setEditForm((prev) => ({ ...prev, [name]: nextValue }));
  };

  const openEdit = async (accountId) => {
    setEditAccountId(accountId);
    setMessage("");
    setError("");

    try {
      const data = await getMemberDetail(accountId);
      setEditForm(toEditForm(data.member || {}));
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
      setEditAccountId(null);
    }
  };

  const saveEdit = async () => {
    if (!editAccountId) return;
    const weakPassword = editPasswordError(editForm, t);
    if (weakPassword) { setError(weakPassword); return; }
    setSaving(true); setMessage(""); setError("");

    try {
      await updateMemberByManager(editAccountId, editAccountPayload(editForm));

      setMessage(t("manager.accounts.messages.editSuccess"));
      setEditAccountId(null);
      await loadMembers();
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  return { editAccountId, setEditAccountId, editForm, updateEditField, openEdit, saveEdit };
}

function useAccountList(members) {
  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState("");
  const [livingFilter, setLivingFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [generationFilter, setGenerationFilter] = useState("");

  const generationOptions = useMemo(() => listGenerations(members), [members]);
  const filteredMembers = useMemo(
    () => filterMembers(members, { search, genderFilter, livingFilter, statusFilter, generationFilter }),
    [members, search, genderFilter, livingFilter, statusFilter, generationFilter]
  );
  const summary = useMemo(() => summarizeMembers(members), [members]);

  const filters = {
    search, setSearch, genderFilter, setGenderFilter, livingFilter, setLivingFilter,
    statusFilter, setStatusFilter, generationFilter, setGenerationFilter, generationOptions,
  };
  return { filters, filteredMembers, summary };
}

export default function useAccounts(t) {
  const currentUser = getStoredUser();

  const { data: members, loading, error: loadError, reload: loadMembers } = useAsyncData(fetchMemberRows, {
    initialData: [],
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setError] = useState("");
  const error = actionError || (loadError ? friendlyErrorMessage(loadError, t) : "");

  const isAdmin = Number(currentUser?.role_id) === 1;
  const canAssignManager = isAdmin || Number(currentUser?.role_id) === 2;
  const actions = { t, setSaving, setMessage, setError, loadMembers };
  const create = useCreateAccount({ ...actions, isAdmin });
  const edit = useEditAccount(actions);
  const list = useAccountList(members);

  return {
    members, loading, loadMembers, saving, message, error, setError, isAdmin, canAssignManager,
    ...create, ...edit, ...list,
  };
}
