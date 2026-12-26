import { useEffect, useRef } from "react";

// Câu hỏi được trang khác gửi kèm khi mở trợ lý: chờ tới lúc trợ lý sẵn sàng rồi gửi đúng một lần.
// Chưa gửi được (chưa có dòng họ, chưa chọn "tôi là ai") thì đặt sẵn vào ô nhập để người dùng không phải gõ lại.
export default function usePendingQuestion({ pending, canSend, blocked, send, setInput, onConsumed }) {
  const handledIdRef = useRef(null);

  useEffect(() => {
    if (!pending?.text || handledIdRef.current === pending.id) return;
    if (canSend) {
      handledIdRef.current = pending.id;
      send(pending.text);
      onConsumed?.();
    } else if (blocked) {
      handledIdRef.current = pending.id;
      setInput(pending.text);
      onConsumed?.();
    }
  }, [pending, canSend, blocked, send, setInput, onConsumed]);
}
