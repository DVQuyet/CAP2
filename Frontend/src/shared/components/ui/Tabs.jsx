import { useId, useRef, useState } from "react";
import { cx, nextTabIndex, tabIds } from "./uiUtils";

// Tabs có roving tabindex: chỉ tab đang chọn nằm trong thứ tự Tab; ←/→ đổi tab (bỏ qua tab vô hiệu), Home/End tới đầu/cuối.
//   items: [{ id, label, content, disabled?, badge? }]
//   Dùng không điều khiển (defaultValue) hoặc điều khiển (value + onChange). busy: panel có aria-busy, vẫn đổi tab được.
export default function Tabs({ items, value, defaultValue, onChange, label, busy = false, className }) {
  const base = `ui-tabs-${useId().replace(/:/g, "")}`;
  const [inner, setInner] = useState(defaultValue ?? items.find((item) => !item.disabled)?.id);
  const current = value ?? inner;
  const refs = useRef({});
  const activeIndex = Math.max(0, items.findIndex((item) => item.id === current));

  const select = (id) => {
    if (value === undefined) setInner(id);
    onChange?.(id);
  };

  const handleKeyDown = (event) => {
    const next = nextTabIndex(items, activeIndex, event.key);
    if (next < 0 || next === activeIndex || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    select(items[next].id);
    refs.current[items[next].id]?.focus();
    refs.current[items[next].id]?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };

  const active = items[activeIndex];
  return (
    <div className={cx("ui-tabs", className)}>
      <div className="ui-tabs__list" role="tablist" aria-label={label} onKeyDown={handleKeyDown}>
        {items.map((item, index) => {
          const ids = tabIds(base, item.id);
          const selected = index === activeIndex;
          return (
            <button
              key={item.id}
              ref={(node) => { refs.current[item.id] = node; }}
              type="button"
              role="tab"
              id={ids.tab}
              className="ui-tabs__tab"
              aria-selected={selected}
              aria-controls={ids.panel}
              tabIndex={selected ? 0 : -1}
              disabled={item.disabled}
              onClick={() => select(item.id)}
            >
              {item.label}
              {item.badge != null ? <span className="ui-tabs__badge">{item.badge}</span> : null}
            </button>
          );
        })}
      </div>
      {active ? (
        <div
          className="ui-tabs__panel"
          role="tabpanel"
          id={tabIds(base, active.id).panel}
          aria-labelledby={tabIds(base, active.id).tab}
          aria-busy={busy ? "true" : undefined}
          tabIndex={0}
        >
          {active.content}
        </div>
      ) : null}
    </div>
  );
}
