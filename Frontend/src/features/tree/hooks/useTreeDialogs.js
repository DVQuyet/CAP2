import { useMemo, useState } from "react";

export function useTreeDialogs(editor) {
  const { people, couplePersonAction, selectedPerson } = editor;
  const [dialog, setDialog] = useState(null);

  const [relationDialog, setRelationDialog] = useState(null);
  const [quickCreateDialog, setQuickCreateDialog] = useState(null);
  const [treeRelationPicker, setTreeRelationPicker] = useState(null);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);

  const [dialogSaving, setDialogSaving] = useState(false);

  const dialogSourcePerson = useMemo(
    () => people.find((person) => Number(person.id) === Number(dialog?.sourcePersonId)) || selectedPerson || null,
    [people, dialog?.sourcePersonId, selectedPerson],
  );

  const quickCreateSourcePerson = useMemo(
    () =>
      people.find((person) => Number(person.id) === Number(quickCreateDialog?.sourcePersonId)) ||
      null,
    [people, quickCreateDialog?.sourcePersonId]
  );
  const coupleActionPerson = useMemo(
    () =>
      people.find((person) => Number(person.id) === Number(couplePersonAction?.personId)) ||
      null,
    [people, couplePersonAction?.personId]
  );

  const treeRelationSource = useMemo(
    () => people.find((person) => Number(person.id) === Number(treeRelationPicker?.sourcePersonId)) || null,
    [people, treeRelationPicker?.sourcePersonId],
  );

  return {
    dialog, setDialog, relationDialog, setRelationDialog, quickCreateDialog, setQuickCreateDialog,
    treeRelationPicker, setTreeRelationPicker, archiveDialogOpen, setArchiveDialogOpen, dialogSaving,
    setDialogSaving, dialogSourcePerson, quickCreateSourcePerson, coupleActionPerson, treeRelationSource,
  };
}
