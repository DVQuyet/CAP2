import { useId, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { hometownSuggestions, mergedProvinceNote } from "../utils/hometown.js";
import "./HometownInput.css";

// Ô quê quán: vẫn là chữ tự do, thêm gợi ý tên tỉnh, thành cho phần đang gõ và ghi chú khi tỉnh đó đã sáp nhập.
export default function HometownInput({ value, ...props }) {
  const { t } = useTranslation();
  const listId = useId();
  const suggestions = useMemo(() => hometownSuggestions(value), [value]);
  const note = useMemo(() => mergedProvinceNote(value), [value]);

  return (
    <div className="hometown-field">
      <input {...props} value={value} list={listId} autoComplete="off" />
      <datalist id={listId}>
        {suggestions.map((item) => (
          <option key={item.value} value={item.value} label={item.province.current ? undefined : item.province.unit} />
        ))}
      </datalist>
      {note && (
        <small className="hometown-field-note" aria-live="polite">
          {t(note.renamed ? "common.hometownRenamed" : "common.hometownMerged", note)}
        </small>
      )}
    </div>
  );
}
