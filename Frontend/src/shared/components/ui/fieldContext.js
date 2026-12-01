import { createContext, useContext } from "react";

// Field truyền id/mô tả/trạng thái xuống Input, Select, Textarea để không phải nối tay.
export const FieldContext = createContext(null);

export function useFieldContext() {
  return useContext(FieldContext);
}
