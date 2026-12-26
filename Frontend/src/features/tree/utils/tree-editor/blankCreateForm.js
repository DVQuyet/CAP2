import { CANVAS_PADDING, CARD_WIDTH, LEVEL_HEIGHT, SIBLING_GAP } from "../../model/config.js";
import { toInt } from "./treePersonUtils.js";

export function blankCreateForm(relation, selectedPerson, spouse) {
  const selectedGeneration = toInt(selectedPerson?.generation, 1) || 1;
  const selectedX = toInt(selectedPerson?.tree_x, CANVAS_PADDING);
  const selectedY = toInt(selectedPerson?.tree_y, CANVAS_PADDING);
  const relationGender =
    relation === "spouse"
      ? Number(selectedPerson?.gender) === 1
        ? "2"
        : "1"
      : relation === "mother"
        ? "2"
        : "1";
  const generation =
    relation === "child"
      ? selectedGeneration + 1
      : relation === "father" || relation === "mother"
        ? Math.max(1, selectedGeneration - 1)
        : selectedGeneration;
  const x =
    relation === "spouse"
      ? selectedX + CARD_WIDTH + SIBLING_GAP
      : relation === "child"
        ? selectedX
        : relation === "father" || relation === "mother"
          ? selectedX + (relation === "mother" ? CARD_WIDTH + SIBLING_GAP : 0)
          : CANVAS_PADDING;
  const y =
    relation === "child"
      ? selectedY + LEVEL_HEIGHT
      : relation === "father" || relation === "mother"
        ? Math.max(80, selectedY - LEVEL_HEIGHT)
        : relation === "spouse"
          ? selectedY
          : CANVAS_PADDING;

  return {
  display_name: "",
  surname: selectedPerson?.surname || spouse?.surname || "",
  middle_name: "",
  first_name: "",
  gender: relationGender,
  birth_date: "",
  death_date: "",
  is_living: "1",
  generation: String(generation),
  branch: selectedPerson?.branch != null ? String(selectedPerson.branch) : "",
  hometown: selectedPerson?.hometown || "",
  avatar_url: "",
  bio: "",
  note: "",
  tree_x: String(Math.round(x)),
  tree_y: String(Math.round(y)),

  account_email: "",
  account_password: "",
};
}
