const pages = ["Home", "Library", "Account"];

export function showPage(name) {
  for (const p of pages) {
    document.getElementById(`page${p}`)?.classList.toggle("hidden", p !== name);
  }

  document.querySelectorAll(".navBtn").forEach((b) => {
    b.classList.toggle("navBtnActive", b.dataset.page === name);
  });
}

export function initRouter() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".navBtn");
    if (!btn) return;
    showPage(btn.dataset.page);
  });

  showPage("Home");
}