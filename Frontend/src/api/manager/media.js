import i18n from "../../i18n/i18n";
import { asArray, request } from "./request.js";

export const getMediaAPI = () =>
  request("/media", {}, i18n.t("apiErrors.manager.loadMedia"));

export const getMediaLibraryData = async () => asArray(await getMediaAPI());
