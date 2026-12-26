import { useState } from "react";
import {
  getBillingPlans,
  createBillingPlan,
  updateBillingPlan,
} from "../../../api/billingService";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { getEmptyPlanForm, getPlanPayload, toPlanForm } from "../model/billingPlans.js";

export default function usePlanEditor(t, { clanId, setMessage, setPlans, loadBillingForClan }) {
  const [planEditorOpen, setPlanEditorOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [planForm, setPlanForm] = useState(getEmptyPlanForm());
  const [planSaving, setPlanSaving] = useState(false);

  const openCreatePlanEditor = () => {
    setEditingPlan(null);
    setPlanForm(getEmptyPlanForm());
    setPlanEditorOpen(true);
    setMessage("");
  };

  const openEditPlanEditor = (plan) => {
    setEditingPlan(plan);
    setPlanForm(toPlanForm(plan));
    setPlanEditorOpen(true);
    setMessage("");
  };

  const closePlanEditor = () => {
    setPlanEditorOpen(false);
    setEditingPlan(null);
    setPlanForm(getEmptyPlanForm());
  };

  const updatePlanFormField = (field, value) => {
    setPlanForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSavePlan = async (event) => {
    event.preventDefault();
    try {
      setPlanSaving(true);
      setMessage("");

      const payload = getPlanPayload(planForm);

      if (editingPlan?.id) {
        await updateBillingPlan(editingPlan.id, payload);
        setMessage(t("billingPayment.messages.planUpdated"));
      } else {
        await createBillingPlan(payload);
        setMessage(t("billingPayment.messages.planAdded"));
      }

      const plansResult = await getBillingPlans();
      setPlans(plansResult?.plans || []);
      if (clanId) await loadBillingForClan(clanId);
      closePlanEditor();
    } catch (error) {
      setMessage(friendlyErrorMessage(error, t));
    } finally {
      setPlanSaving(false);
    }
  };

  return {
    planEditorOpen, editingPlan, planForm, planSaving, openCreatePlanEditor,
    openEditPlanEditor, closePlanEditor, updatePlanFormField, handleSavePlan,
  };
}
