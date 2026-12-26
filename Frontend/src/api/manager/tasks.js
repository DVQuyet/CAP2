import i18n from "../../i18n/i18n";
import { request } from "./request.js";

export const assignTaskAPI = (data) =>
  request(
    "/assign-task",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.assignTask")
  );

export const bulkAssignTasksAPI = (data) =>
  request(
    "/tasks/bulk-assign",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.bulkAssignTasks")
  );

export const getTasksAPI = (params = {}) => {
  const query = new URLSearchParams();

  if (params.event_id) query.set("event_id", params.event_id);
  if (params.clan_id) query.set("clan_id", params.clan_id);

  const suffix = query.toString() ? `?${query.toString()}` : "";

  return request(`/tasks${suffix}`, {}, i18n.t("apiErrors.manager.loadTasks"));
};

export const completeTaskAPI = (assignmentId) =>
  request(
    `/tasks/${assignmentId}/complete`,
    {
      method: "PATCH",
    },
    i18n.t("apiErrors.manager.updateTaskStatus")
  );

export const updateAssignedTaskAPI = (taskId, data) =>
  request(
    `/tasks/${taskId}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.updateTask")
  );

export const deleteAssignedTaskAPI = (taskId, data = {}) =>
  request(
    `/tasks/${taskId}`,
    {
      method: "DELETE",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.deleteTask")
  );
