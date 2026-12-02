import { apiRequest } from "../../services/api";
import { gedcomImportForm } from "./model/gedcomImport.js";
import { MANAGER_BASE_URL } from "../../api/managerService";

const importPath = `${MANAGER_BASE_URL}/tree/import.gedcom`;

export function previewGedcomImport(file, clanId) {
  return apiRequest(`${importPath}/preview`, { method: "POST", body: gedcomImportForm(file, clanId) });
}

export function commitGedcomImport(file, clanId, confirmation) {
  return apiRequest(`${importPath}/commit`, { method: "POST", body: gedcomImportForm(file, clanId, confirmation) });
}
