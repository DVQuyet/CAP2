import { Component, lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import LoadingState from "../../../shared/components/LoadingState";
import { importChatWindow } from "./chatWindowLoader.js";

// Cửa sổ trò chuyện (danh sách tin, ô nhập, giọng nói, thẻ quan hệ) nặng hơn cả layout nhưng chỉ cần khi bấm nút:
// mã chỉ tải ở lần mở đầu tiên. Nút mở nằm ở AIChatGateway nên hiện ngay cùng layout.
const ChatWindow = lazy(importChatWindow);

function WindowLoading() {
  const { t } = useTranslation();
  return (
    <div className="ai-chat-window">
      <div className="ai-chat-messages">
        <LoadingState variant="rows" count={3} label={t("aiChat.windowLoading")} />
      </div>
    </div>
  );
}

function WindowLoadFailed({ onClose }) {
  const { t } = useTranslation();
  return (
    <div className="ai-chat-window" role="alert">
      <div className="state-box is-error">
        <span className="material-symbols-outlined state-icon" aria-hidden="true">cloud_off</span>
        <p className="state-hint">{t("aiChat.windowLoadFailed")}</p>
        <button type="button" className="state-action" onClick={() => window.location.reload()}>{t("common.reload")}</button>
        <button type="button" className="state-action" onClick={onClose}>{t("common.close")}</button>
      </div>
    </div>
  );
}

// Tải hỏng (mất mạng, bản triển khai mới đã gỡ tệp cũ): báo trong khung trợ lý, không làm trắng cả trang.
class LoadBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <WindowLoadFailed onClose={this.props.onClose} /> : this.props.children;
  }
}

export default function LazyChatWindow(props) {
  return (
    <LoadBoundary onClose={props.onClose}>
      <Suspense fallback={<WindowLoading />}>
        <ChatWindow {...props} />
      </Suspense>
    </LoadBoundary>
  );
}
