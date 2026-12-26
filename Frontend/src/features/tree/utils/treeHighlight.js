// Đã mất: có ngày mất hoặc được đánh dấu is_living = 0; null/bỏ trống là chưa rõ (cùng quy tắc với personFacts.js).
const isMarkedDeceased = (person) => Boolean(person?.death_date)
  || (person?.is_living != null && person.is_living !== "" && Number(person.is_living) === 0);

export function getPersonHighlightState(person, options = {}) {
  const id = Number(person?.id);
  const onlineIds = options.onlinePersonIds || new Set();
  const editingIds = options.editingPersonIds || new Set();
  const errorMap = options.validationErrors || new Map();

  return {
    online: onlineIds.has(id),
    path: Boolean(options.pathPersonIds?.has(id)),
    search: Number(options.searchPersonId) === id || Boolean(options.searchPersonIds?.has(id)),
    selected: Number(options.selectedPersonId) === id,
    self: Number(options.selfPersonId) === id,
    editing: editingIds.has(id),
    error: errorMap.has(id),
    deceased: isMarkedDeceased(person),
    errors: errorMap.get(id) || [],
  };
}

export function highlightClassNames(state = {}) {
  return [
    state.online ? "is-online" : "",
    state.path ? "is-onPath" : "",
    state.search ? "is-searchMatch" : "",
    state.selected ? "is-selected" : "",
    state.self ? "is-self" : "",
    state.editing ? "is-editing" : "",
    state.error ? "is-invalid" : "",
  ].filter(Boolean).join(" ");
}

