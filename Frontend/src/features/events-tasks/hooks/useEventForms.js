import { useState } from "react";
import useDismissable from "../../../shared/hooks/useDismissable";
import { shouldResetEventForm } from "../model/eventWindow.js";
import { toEditEventForm } from "../model/taskForms.js";

export default function useEventForms(selectedEvent) {
  const { requestClose, backdropProps } = useDismissable();
  const [saving, setSaving] = useState(false);
  const [formEvent, setFormEvent] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [form, setForm] = useState({ event_id: "", member_ids: [], title: "", description: "", due_date: "" });
  const [eventForm, setEventForm] = useState({ title: "", start_date: "", end_date: "", description: "" });
  const [editEventForm, setEditEventForm] = useState({ title: "", start_date: "", end_date: "", description: "" });
  // Form tạo sự kiện: có nhập tiêu đề/mô tả thì hỏi lại trước khi đóng.
  const createFormDirty = Boolean(eventForm.title.trim() || eventForm.description.trim());
  const closeCreateForm = () => setShowCreateForm(false);
  const [showEditEventModal, setShowEditEventModal] = useState(false);
  const [showAssignTaskModal, setShowAssignTaskModal] = useState(false);

  // Đổi sự kiện đang chọn thì nạp lại form sửa sự kiện và event_id của form giao việc.
  if (shouldResetEventForm(selectedEvent, formEvent, showEditEventModal)) {
    setFormEvent(selectedEvent);
    setEditEventForm(toEditEventForm(selectedEvent));
    setForm((prev) => ({ ...prev, event_id: selectedEvent ? String(selectedEvent.id) : "" }));
  }

  return {
    saving, setSaving, form, setForm, eventForm, setEventForm, editEventForm, setEditEventForm,
    showCreateForm, setShowCreateForm, showEditEventModal, setShowEditEventModal,
    showAssignTaskModal, setShowAssignTaskModal, createFormDirty, closeCreateForm, requestClose, backdropProps,
  };
}
