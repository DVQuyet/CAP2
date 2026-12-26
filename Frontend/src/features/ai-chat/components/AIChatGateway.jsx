import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getStoredUser } from "../../../shared/utils/auth";
import { getMeContext, getMeContextPeople, setCurrentPerson } from "../../../api/chatbotService";
import useAsyncData from "../../../shared/hooks/useAsyncData.js";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { useLauncherAway } from "../hooks/useLauncherAway.js";
import { preloadChatWindow } from "./chatWindowLoader.js";
import LazyChatWindow from "./LazyChatWindow";
import "./AIChat.css";

const AIChatGateway = () => {
  const { t } = useTranslation();
  const launcherRef = useRef(null);
  const wasOpenRef = useRef(false);
  const [open, setOpen] = useState(false);
  const launcherAway = useLauncherAway(!open);
  const user = useMemo(() => getStoredUser() || {}, []);
  const fallbackAccountId = user.account_id || user.id || null;

  const loadContext = useCallback(async () => {
    const data = await getMeContext();
    const context = {
      accountId: data.accountId || fallbackAccountId,
      clanId: data.clanId || null,
      clanName: data.clanName || "",
      currentMemberId: data.currentMemberId || null,
      currentMemberName: data.currentMemberName || "",
      needsPersonSelection: Boolean(data.needsPersonSelection),
    };
    if (!context.clanId || context.currentMemberId) return { context, people: [] };
    const peopleData = await getMeContextPeople({ limit: 120 });
    return { context, people: peopleData.people || [] };
  }, [fallbackAccountId]);

  const { data, loading: contextLoading, error, reload: retryContext, setData } = useAsyncData(loadContext, { enabled: open });
  const context = data?.context ?? null;
  const people = data?.people ?? [];
  const contextError = useMemo(() => (error ? friendlyErrorMessage(error, t) : ""), [error, t]);

  // Đóng cửa sổ (Esc / nút đóng): trả focus về nút mở.
  useEffect(() => {
    if (wasOpenRef.current && !open) launcherRef.current?.focus();
    wasOpenRef.current = open;
  }, [open]);
  const handleBindPerson = async (person) => {
    if (!person?.id || !context?.clanId) return;
    const bound = await setCurrentPerson({ personId: person.id, clanId: context.clanId });
    setData((current) => {
      const prev = current?.context;
      return {
        people: current?.people ?? [],
        context: {
          ...(prev || {}),
          accountId: bound.accountId || prev?.accountId || fallbackAccountId,
          clanId: bound.clanId || prev?.clanId || null,
          currentMemberId: bound.currentMemberId || person.id,
          currentMemberName: bound.currentMemberName || person.name,
          needsPersonSelection: false,
        },
      };
    });
  };

  return (
    <div className={`ai-chat-widget${open ? " is-open" : launcherAway ? " is-away" : ""}`}>
      {open ? (
        <LazyChatWindow
          context={context}
          contextLoading={contextLoading}
          contextError={contextError}
          onRetryContext={retryContext}
          people={people}
          peopleLoading={contextLoading}
          onBindPerson={handleBindPerson}
          onClose={() => setOpen(false)}
        />
      ) : null}
      <button
        type="button" className="ai-chat-btn"
        ref={launcherRef}
        onPointerEnter={preloadChatWindow}
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? t("aiChat.launcherClose") : t("aiChat.launcherOpen")}
        aria-expanded={open}
        title={open ? t("aiChat.launcherClose") : t("aiChat.launcherOpen")}
      >
        <span className="material-symbols-outlined" aria-hidden="true">{open ? "close" : "psychology"}</span>
      </button>
    </div>
  );
};

export default AIChatGateway;
