// Hai kiểu điều khiển nhỏ dùng chung trong hộp xuất cây.
export function Segmented({ label, items, value, onChange, disabled }) {
  return (
    <div className="fte2-segmented fte2-segmented--block" role="group" aria-label={label}>
      {items.map((item) => (
        <button key={item.value} type="button" className={value === item.value ? "is-active" : ""} aria-pressed={value === item.value} onClick={() => onChange(item.value)} disabled={disabled}>
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function CheckRow({ label, checked, onChange, disabled }) {
  return (
    <label className="fte-checkRow">
      <input type="checkbox" checked={Boolean(checked)} onChange={(event) => onChange(event.target.checked)} disabled={disabled} />
      <span>{label}</span>
    </label>
  );
}
