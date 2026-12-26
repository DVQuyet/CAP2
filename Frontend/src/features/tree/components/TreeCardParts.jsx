import { withMediaAccess } from "../../../shared/utils/media";
import { genderKey, initialsOf } from "../utils/tree-editor/treeCardInfo";
import { isKnownDeceased } from "../model/livingStatus.js";

export function PersonAvatar({ person, name }) {
  const className = `fte2-avatar is-${genderKey(person)}${isKnownDeceased(person) ? " is-deceased" : ""}`;
  return person?.avatar_url
    ? <img className={className} src={withMediaAccess(person.avatar_url)} alt="" draggable={false} />
    : <span className={className} aria-hidden="true">{initialsOf(name)}</span>;
}

export function CardPersonBody({ person, name, meta, showAvatar }) {
  return (
    <>
      {showAvatar ? <PersonAvatar person={person} name={name} /> : null}
      <div className="fte2-cardText">
        <div className="fte-cardName">
          <span>{name}</span><span className="fte-cardCallName" aria-hidden="true">{name.trim().split(/\s+/).at(-1)}</span>
        </div>
        {meta ? <div className="fte-cardMeta">{meta}</div> : null}
      </div>
    </>
  );
}
