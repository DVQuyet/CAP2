import { useCallback, useLayoutEffect, useRef, useState } from "react";

// Chặn phản hồi về muộn ghi vào chỗ khác: mỗi lần `key` đổi (đổi sự kiện, đổi dòng họ) là một phạm vi mới.
// Giữ `scope` lúc gửi yêu cầu; nhận kết quả thì chỉ dùng khi isCurrent(scope). Gỡ component thì mọi phạm vi hết hiệu lực.
export default function useRequestScope(key) {
  const [scope, setScope] = useState({ key });
  if (scope.key !== key) setScope({ key });
  const current = useRef(null);
  useLayoutEffect(() => {
    current.current = scope;
    return () => { current.current = null; };
  }, [scope]);
  const isCurrent = useCallback((candidate) => current.current === candidate, []);
  return { scope, isCurrent };
}
