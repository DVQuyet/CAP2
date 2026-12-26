import { useTranslation } from "react-i18next";
import { buildRelationPath, getMentionedPeople } from "../model/relationPath.js";
import { MentionedPeople, RelationTrail } from "./PersonTrail";

// Thẻ trả lời quan hệ kiểu trang sổ: "Quan hệ: ông nội", vì sao gọi như vậy, rồi đường quan hệ có tên từng người, bấm được để mở trên cây.
// Câu trả lời dạng danh sách người (không có đường quan hệ) thì hiện hàng thẻ người.
export default function RelationshipCard({ message, currentMemberId, onOpenPerson, hidePeople = false }) {
  const { t } = useTranslation();
  const path = buildRelationPath(message, { currentMemberId, t });
  if (!path) return hidePeople ? null : <MentionedPeople people={getMentionedPeople(message)} onOpen={onOpenPerson} />;

  return (
    <section className="ai-relationship-card" aria-label={t("aiChat.relationEyebrow")}>
      {path.label ? (
        <header className="ai-relationship-head">
          <span className="ai-relationship-eyebrow">{t("aiChat.relationEyebrow")}</span>
          <strong className="ai-relationship-title">{path.label}</strong>
        </header>
      ) : null}
      {path.reason ? <p className="ai-relationship-reason">{path.reason}</p> : null}
      <RelationTrail items={path.items} onOpen={onOpenPerson} />
    </section>
  );
}
