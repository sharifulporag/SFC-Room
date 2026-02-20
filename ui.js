export function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
  document.body.classList.add("overflow-hidden");
}

export function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
  document.body.classList.remove("overflow-hidden");
}

export function fmt(ts) {
  if (!ts) return "—";
  if (typeof ts.toDate === "function") return ts.toDate().toLocaleString();
  return String(ts);
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}