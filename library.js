// /src/library.js
import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";
import {
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot,
  getDoc,
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";

/* ========= Config ========= */
const BOOKS_COL = "library_books"; // ✅ collection name for books
const ADMINS_DOC = { col: "config", id: "admins" }; // config/admins -> { emails: [] }

/* ========= Tiny UI helpers (no console needed) ========= */
const $ = (id) => document.getElementById(id);

function openModal(id) {
  const el = $(id);
  if (!el) return;
  el.classList.remove("hidden");
}
function closeModal(id) {
  const el = $(id);
  if (!el) return;
  el.classList.add("hidden");
}
function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
function toast(title, text) {
  const t = $("toast");
  if (!t) return alert(`${title}\n${text}`);
  $("toastTitle").textContent = title;
  $("toastText").textContent = text;
  t.style.display = "block";
}
$("toastClose")?.addEventListener("click", () => {
  const t = $("toast");
  if (t) t.style.display = "none";
});

/* ========= State ========= */
let isAdmin = false;
let liveBooks = []; // array of {id, ...data}
let currentFilter = "all"; // all | available | issued
let editingBookId = null;
let issueBookId = null;
let unsubBooks = null;

/* ========= Admin check ========= */
async function checkIsAdmin(email) {
  if (!email) return false;
  try {
    const ref = doc(db, ADMINS_DOC.col, ADMINS_DOC.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;

    const emails = snap.data()?.emails || [];
    return Array.isArray(emails) && emails.includes(email);
  } catch (e) {
    // no console: show tiny toast
    toast("Admin check failed", e?.message || "Unknown error");
    return false;
  }
}

/* ========= DOM ========= */
const libUserType = $("libUserType");
const btnAddBook = $("btnAddBook");
const btnLibExportPdf = $("btnLibExportPdf");
const btnAddBookEmpty = $("btnAddBookEmpty");

const libSearch = $("libSearch");
const libCategory = $("libCategory");
const libCount = $("libCount");

const chipAll = $("chipAll");
const chipAvailable = $("chipAvailable");
const chipIssued = $("chipIssued");

const statTotal = $("statTotal");
const statAvailable = $("statAvailable");
const statIssued = $("statIssued");
const statCategories = $("statCategories");

const libGrid = $("libGrid");
const libEmpty = $("libEmpty");

/* Book modal */
const bookModal = $("bookModal");
const closeBookModal = $("closeBookModal");
const bookModalTitle = $("bookModalTitle");
const bookForm = $("bookForm");
const bookName = $("bookName");
const bookAuthor = $("bookAuthor");
const bookCode = $("bookCode");
const bookCategory = $("bookCategory");
const bookDesc = $("bookDesc");
const bookMsg = $("bookMsg");

/* Issue modal */
const issueModal = $("issueModal");
const closeIssueModal = $("closeIssueModal");
const issueForm = $("issueForm");
const issueTo = $("issueTo");
const issueCdc = $("issueCdc");
const issueDate = $("issueDate");
const issueMsg = $("issueMsg");
const issueSub = $("issueSub");
const btnMarkReturn = $("btnMarkReturn");

/* ========= Init filters UI ========= */
function setChipActive(which) {
  chipAll?.classList.toggle("chipActive", which === "all");
  chipAvailable?.classList.toggle("chipActive", which === "available");
  chipIssued?.classList.toggle("chipActive", which === "issued");
}

chipAll?.addEventListener("click", () => {
  currentFilter = "all";
  setChipActive("all");
  render();
});
chipAvailable?.addEventListener("click", () => {
  currentFilter = "available";
  setChipActive("available");
  render();
});
chipIssued?.addEventListener("click", () => {
  currentFilter = "issued";
  setChipActive("issued");
  render();
});

libSearch?.addEventListener("input", render);
libCategory?.addEventListener("change", render);

/* ========= Modals open/close ========= */
btnAddBook?.addEventListener("click", () => openAddBook());
btnAddBookEmpty?.addEventListener("click", () => openAddBook());

closeBookModal?.addEventListener("click", () => closeModal("bookModal"));
closeIssueModal?.addEventListener("click", () => closeModal("issueModal"));

/* ========= Default issue date ========= */
function setDefaultIssueDate() {
  if (!issueDate) return;
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  issueDate.value = `${yyyy}-${mm}-${dd}`;
}

/* ========= Firestore listeners ========= */
function listenBooks(onChange, onError) {
  const q = query(collection(db, BOOKS_COL), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => onError(err)
  );
}

/* ========= Actions ========= */
function openAddBook() {
  if (!isAdmin) return toast("Admin only", "Only admin can add books.");
  editingBookId = null;
  bookModalTitle.textContent = "Add Book";
  bookMsg.textContent = "";
  bookForm?.reset();
  openModal("bookModal");
}

function openEditBook(book) {
  if (!isAdmin) return toast("Admin only", "Only admin can edit books.");
  editingBookId = book.id;
  bookModalTitle.textContent = "Edit Book";
  bookMsg.textContent = "";
  bookName.value = book.title || "";
  bookAuthor.value = book.author || "";
  bookCode.value = book.code || "";
  bookCategory.value = book.category || "";
  bookDesc.value = book.description || "";
  openModal("bookModal");
}

function openIssueModal(book) {
  issueBookId = book.id;
  issueMsg.textContent = "";
  setDefaultIssueDate();

  const isIssued = book.status === "issued";
  issueSub.textContent = isIssued
    ? `Currently issued to: ${book.issuedTo?.name || "—"}`
    : "Mark this book as issued";

  // if already issued, show existing info
  issueTo.value = isIssued ? (book.issuedTo?.name || "") : "";
  issueCdc.value = isIssued ? (book.issuedTo?.cdc || "") : "";

  // return button only visible when issued
  btnMarkReturn?.classList.toggle("hidden", !isIssued);

  openModal("issueModal");
}

async function saveBook(payload) {
  if (!isAdmin) throw new Error("Admin only.");

  const clean = {
    title: String(payload.title || "").trim(),
    author: String(payload.author || "").trim(),
    code: String(payload.code || "").trim(),
    category: String(payload.category || "").trim(),
    description: String(payload.description || "").trim(),
  };

  if (!clean.title || !clean.code || !clean.category) {
    throw new Error("Title, Code, and Category are required.");
  }

  // unique code (client-side check)
  const duplicate = liveBooks.some(
    (b) =>
      b.code?.toLowerCase() === clean.code.toLowerCase() &&
      b.id !== editingBookId
  );
  if (duplicate) {
    throw new Error("This Code already exists. Use another code.");
  }

  if (!editingBookId) {
    await addDoc(collection(db, BOOKS_COL), {
      ...clean,
      status: "available",
      issuedTo: null,
      issuedAt: null,
      createdAt: serverTimestamp(),
      createdByUid: auth.currentUser?.uid || null,
    });
  } else {
    const ref = doc(db, BOOKS_COL, editingBookId);
    await updateDoc(ref, {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  }
}

async function issueBook({ name, cdc, date }) {
  if (!issueBookId) throw new Error("No book selected.");
  const ref = doc(db, BOOKS_COL, issueBookId);

  const n = String(name || "").trim();
  if (!n) throw new Error("Issued To (Name) is required.");
  if (!date) throw new Error("Date is required.");

  await updateDoc(ref, {
    status: "issued",
    issuedTo: { name: n, cdc: String(cdc || "").trim() },
    issuedAt: date, // store as string YYYY-MM-DD (simple)
    updatedAt: serverTimestamp(),
  });
}

async function returnBook() {
  if (!isAdmin) throw new Error("Admin only to return (optional).");
  if (!issueBookId) throw new Error("No book selected.");
  const ref = doc(db, BOOKS_COL, issueBookId);
  await updateDoc(ref, {
    status: "available",
    issuedTo: null,
    issuedAt: null,
    updatedAt: serverTimestamp(),
  });
}

async function deleteBook(bookId) {
  if (!isAdmin) throw new Error("Admin only.");
  const ok = confirm("Delete this book permanently?");
  if (!ok) return;
  await deleteDoc(doc(db, BOOKS_COL, bookId));
}

/* ========= Forms ========= */
bookForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  bookMsg.textContent = "";

  try {
    await saveBook({
      title: bookName.value,
      author: bookAuthor.value,
      code: bookCode.value,
      category: bookCategory.value,
      description: bookDesc.value,
    });

    closeModal("bookModal");
    toast("Saved", "Book saved successfully.");
  } catch (err) {
    bookMsg.textContent = err?.message || "Save failed";
    toast("Save failed", err?.message || "Unknown error");
  }
});

issueForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  issueMsg.textContent = "";

  try {
    await issueBook({
      name: issueTo.value,
      cdc: issueCdc.value,
      date: issueDate.value,
    });

    closeModal("issueModal");
    toast("Issued", "Book marked as issued.");
  } catch (err) {
    issueMsg.textContent = err?.message || "Issue failed";
    toast("Issue failed", err?.message || "Unknown error");
  }
});

btnMarkReturn?.addEventListener("click", async () => {
  issueMsg.textContent = "";
  try {
    await returnBook();
    closeModal("issueModal");
    toast("Returned", "Book marked as available.");
  } catch (err) {
    issueMsg.textContent = err?.message || "Return failed";
    toast("Return failed", err?.message || "Unknown error");
  }
});

/* ========= Render ========= */
function badgeStatus(book) {
  const issued = book.status === "issued";
  return issued
    ? `<span class="inline-flex items-center text-[11px] font-extrabold px-2 py-1 rounded-full border border-pink-500/30 bg-white/5 text-white/80">Issued</span>`
    : `<span class="inline-flex items-center text-[11px] font-extrabold px-2 py-1 rounded-full border border-pink-500/30 bg-white/5 text-green-400">Available</span>`;
}

function renderStats(list) {
  const total = list.length;
  const available = list.filter((b) => b.status !== "issued").length;
  const issued = total - available;
  const categories = new Set(list.map((b) => b.category).filter(Boolean)).size;

  if (statTotal) statTotal.textContent = String(total);
  if (statAvailable) statAvailable.textContent = String(available);
  if (statIssued) statIssued.textContent = String(issued);
  if (statCategories) statCategories.textContent = String(categories);
}

function applyFilters(list) {
  const q = String(libSearch?.value || "").trim().toLowerCase();
  const cat = String(libCategory?.value || "all");

  return list.filter((b) => {
    // filter by chip
    if (currentFilter === "available" && b.status === "issued") return false;
    if (currentFilter === "issued" && b.status !== "issued") return false;

    // category
    if (cat !== "all" && String(b.category || "") !== cat) return false;

    // search
    if (!q) return true;
    return (
      String(b.title || "").toLowerCase().includes(q) ||
      String(b.author || "").toLowerCase().includes(q) ||
      String(b.code || "").toLowerCase().includes(q)
    );
  });
}

function render() {
  if (!libGrid) return;

  const filtered = applyFilters(liveBooks);
  libCount.textContent = String(filtered.length);

  renderStats(liveBooks);

  // empty state
  const empty = liveBooks.length === 0;
  libEmpty?.classList.toggle("hidden", !empty);

  // show add in empty state only for admin
  btnAddBookEmpty?.classList.toggle("hidden", !isAdmin);

  libGrid.innerHTML = "";

  if (!filtered.length) {
    // no results (not empty library, but filtered)
    if (!empty) {
      libGrid.innerHTML = `
        <div class="sm:col-span-2 lg:col-span-3 rounded-3xl border border-pink-500/40 bg-white/5 p-8 text-center">
          <div class="text-lg font-extrabold">No results</div>
          <div class="mt-1 text-sm text-white/60">Try another search or filter.</div>
        </div>
      `;
    }
    return;
  }

  for (const b of filtered) {
    const issuedInfo =
      b.status === "issued"
        ? `
          <div class="mt-2 text-xs text-white/60">
            Issued to: <span class="font-extrabold text-white">${escapeHtml(b.issuedTo?.name || "—")}</span>
            ${b.issuedAt ? `<span class="ml-2">• ${escapeHtml(b.issuedAt)}</span>` : ""}
          </div>
        `
        : `<div class="mt-2 text-xs text-white/60">Ready to issue</div>`;

    const adminActions = isAdmin
      ? `
        <div class="mt-3 grid grid-cols-2 gap-2">
          <button class="btn-ghost px-3" data-act="edit" data-id="${b.id}">Edit</button>
          <button class="btn-ghost px-3" data-act="delete" data-id="${b.id}">Delete</button>
        </div>
      `
      : "";

    libGrid.insertAdjacentHTML(
      "beforeend",
      `
      <div class="rounded-3xl border border-pink-500/40 bg-white/5 p-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-sm font-extrabold">${escapeHtml(b.title || "—")}</div>
            <div class="mt-1 text-xs text-white/60">
              <span class="font-extrabold text-white/80">${escapeHtml(b.code || "")}</span>
              ${b.author ? ` • ${escapeHtml(b.author)}` : ""}
            </div>
          </div>
          ${badgeStatus(b)}
        </div>

        <div class="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div class="rounded-2xl border border-pink-500/20 bg-black p-3">
            <div class="text-xs text-white/60">Category</div>
            <div class="font-extrabold">${escapeHtml(b.category || "—")}</div>
          </div>
          <div class="rounded-2xl border border-pink-500/20 bg-black p-3">
            <div class="text-xs text-white/60">Status</div>
            <div class="font-extrabold">${b.status === "issued" ? "Issued" : "Available"}</div>
          </div>
        </div>

        ${issuedInfo}

        <button class="mt-3 btn-green w-full" data-act="issue" data-id="${b.id}">
          ${b.status === "issued" ? "Update / Return" : "Issue Book"}
        </button>

        ${adminActions}
      </div>
      `
    );
  }
}

/* ========= Click actions ========= */
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;

  const act = btn.dataset.act;
  const id = btn.dataset.id;
  const book = liveBooks.find((x) => x.id === id);

  try {
    if (act === "issue") {
      if (!book) return;
      openIssueModal(book);
    }

    if (act === "edit") {
      if (!book) return;
      openEditBook(book);
    }

    if (act === "delete") {
      await deleteBook(id);
      toast("Deleted", "Book deleted.");
    }
  } catch (err) {
    toast("Action failed", err?.message || "Unknown error");
  }
});

/* ========= Admin UI toggles ========= */
function applyAdminUI() {
  // badge
  if (libUserType) {
    libUserType.classList.remove("hidden");
    libUserType.textContent = isAdmin ? "Admin" : "General";
  }

  // buttons
  btnAddBook?.classList.toggle("hidden", !isAdmin);
  btnLibExportPdf?.classList.toggle("hidden", !isAdmin);
  btnAddBookEmpty?.classList.toggle("hidden", !isAdmin);
}

/* ========= Optional: PDF export (only if you added jsPDF in library.html) ========= */
btnLibExportPdf?.addEventListener("click", () => {
  if (!isAdmin) return toast("Admin only", "Only admin can export PDF.");

  const JsPDF = window.jspdf?.jsPDF;
  if (!JsPDF) return toast("PDF error", "jsPDF not loaded in library.html");

  const pdf = new JsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  pdf.setFontSize(16);
  pdf.text("SFC Library — Books", 40, 40);

  const rows = liveBooks.slice().reverse().map((b, i) => ([
    String(i + 1),
    b.title || "",
    b.code || "",
    b.author || "",
    b.category || "",
    b.status || "",
    b.status === "issued" ? (b.issuedTo?.name || "") : "",
    b.issuedAt || "",
  ]));

  if (!pdf.autoTable) {
    pdf.setFontSize(10);
    pdf.text("jspdf-autotable not loaded.", 40, 70);
    pdf.save("SFC_Library.pdf");
    return;
  }

  pdf.autoTable({
    startY: 70,
    head: [["#", "Title", "Code", "Author", "Category", "Status", "Issued To", "Date"]],
    body: rows.length ? rows : [["", "No data", "", "", "", "", "", ""]],
    styles: { fontSize: 8, cellPadding: 5 },
    headStyles: { fillColor: [20, 20, 20] },
    margin: { left: 40, right: 40 },
  });

  pdf.save("SFC_Library.pdf");
});

/* ========= Auth + start ========= */
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    toast("Login required", "Please login from index.html first.");
    return;
  }

  isAdmin = await checkIsAdmin(user.email);
  applyAdminUI();

  unsubBooks?.();
  unsubBooks = listenBooks(
    (rows) => {
      liveBooks = rows;
      render();
    },
    (err) => toast("Listen failed", err?.message || "Unknown error")
  );
});
```0