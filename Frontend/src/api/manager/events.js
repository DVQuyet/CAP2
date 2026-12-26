import i18n from "../../i18n/i18n";
import { request } from "./request.js";

export const getManagerEventsAPI = (params = {}) => {
  const query = new URLSearchParams();

  if (params.clan_id) query.set("clan_id", params.clan_id);
  if (params.limit) query.set("limit", String(params.limit));
  if (params.beforeId) query.set("before_id", String(params.beforeId));

  const suffix = query.toString() ? `?${query.toString()}` : "";

  return request(`/events${suffix}`, {}, i18n.t("apiErrors.manager.loadEvents"));
};

export const createManagerEventAPI = (data) =>
  request(
    "/events",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.createEvent")
  );

export const createEventTaskAPI = (eventId, data) =>
  request(
    `/events/${eventId}/tasks`,
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.createEventTask")
  );

export const updateManagerEventAPI = (eventId, data) =>
  request(
    `/events/${eventId}`,
    {
      method: "PUT",
      body: JSON.stringify(data),
    },
    i18n.t("apiErrors.manager.updateEvent")
  );

export const deleteManagerEventAPI = (eventId, params = {}) => {
  const query = new URLSearchParams();

  if (params.clan_id) query.set("clan_id", params.clan_id);

  const suffix = query.toString() ? `?${query.toString()}` : "";

  return request(
    `/events/${eventId}${suffix}`,
    {
      method: "DELETE",
    },
    i18n.t("apiErrors.manager.deleteEvent")
  );
};
