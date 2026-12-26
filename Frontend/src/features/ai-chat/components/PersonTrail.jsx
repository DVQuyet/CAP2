import { useTranslation } from "react-i18next";

// Một người trong câu trả lời: bấm để mở cây gia phả và đưa tới đúng người đó. Không có id thì chỉ là chữ.
function PersonChip({ person, isEnd = false, onOpen }) {
  const { t } = useTranslation();
  const main = person.name || person.relation;
  const className = `ai-person-chip${isEnd ? " is-end" : ""}`;
  const content = (
    <>
      {person.name && person.relation ? <span className="ai-person-chip__relation">{person.relation}</span> : null}
      <span className="ai-person-chip__name">{main}</span>
    </>
  );
  if (!person.id || !onOpen) return <span className={className}>{content}</span>;
  return (
    <button type="button" className={className} title={t("aiChat.openOnTree", { name: main })} onClick={() => onOpen(person.id)}>
      {content}
      <span className="ui-visually-hidden">{t("aiChat.openOnTreeSuffix")}</span>
    </button>
  );
}

// Đường quan hệ theo thứ tự: Bạn → cha (Trần Văn A) → ông nội (Trần Văn B). Màn hẹp cuộn ngang.
export function RelationTrail({ items, onOpen }) {
  const { t } = useTranslation();
  return (
    <ol className="ai-trail" aria-label={t("aiChat.pathLabel")}>
      {items.map((item, index) => (
        <li key={item.key} className="ai-trail__step">
          {index ? <span className="material-symbols-outlined ai-trail__arrow" aria-hidden="true">arrow_forward</span> : null}
          <PersonChip person={item} isEnd={index === 0 || index === items.length - 1} onOpen={onOpen} />
        </li>
      ))}
    </ol>
  );
}

// Những người được nhắc trong câu trả lời dạng danh sách (cha mẹ, các con, một đời...).
export function MentionedPeople({ people, onOpen }) {
  const { t } = useTranslation();
  if (!people.length) return null;
  return (
    <ul className="ai-trail ai-trail--list" aria-label={t("aiChat.mentionedPeople")}>
      {people.map((person) => (
        <li key={person.id} className="ai-trail__step"><PersonChip person={person} onOpen={onOpen} /></li>
      ))}
    </ul>
  );
}
