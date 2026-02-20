import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";

import { doc, getDoc } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";

import { initRouter, showPage } from "./router.js";
import { initAuthUI, logout } from "./auth.js";
import { listenLogs, addEntry, exitRow, deleteRow } from "./logs.js";
import { openModal, closeModal, fmt, escapeHtml } from "./ui.js";

/* ===== Config ===== */
const TOTAL_SEATS = 8;

let liveRows = [];
let unsub = null;

/* ===== Admin ===== */
let isAdmin = false;

async function checkIsAdmin(email) {
  if (!email) return false;

  const ref = doc(db, "config", "admins");
  const snap = await getDoc(ref);
  if (!snap.exists()) return false;

  const emails = snap.data()?.emails || [];
  return Array.isArray(emails) && emails.includes(email);
}

/* ===== Init ===== */
initAuthUI();
initRouter();

/* ===== DOM ===== */
const authScreen = document.getElementById("authScreen");
const appShell = document.getElementById("appShell");

const topUserType = document.getElementById("topUserType");

const accountEmail = document.getElementById("accountEmail");
const accountType = document.getElementById("accountType");

const adminToolsWrap = document.getElementById("adminToolsWrap");
const btnExportPdf = document.getElementById("btnExportPdf");
const btnMonthlyReport = document.getElementById("btnMonthlyReport");

const closeReportModal = document.getElementById("closeReportModal");
const closeReportModal2 = document.getElementById("closeReportModal2");

const reportMonth = document.getElementById("reportMonth");
const reportYear = document.getElementById("reportYear");
const btnGenerateReport = document.getElementById("btnGenerateReport");
const btnReportPdf = document.getElementById("btnReportPdf");
const reportStatus = document.getElementById("reportStatus");
const reportTbody = document.getElementById("reportTbody");
const personTbody = document.getElementById("personTbody");
const sumExits = document.getElementById("sumExits");
const sumNights = document.getElementById("sumNights");
const sumAvg = document.getElementById("sumAvg");
const sumTop = document.getElementById("sumTop");

const searchInput = document.getElementById("searchInput");
const logTbody = document.getElementById("logTbody");
const mobileList = document.getElementById("mobileList");
const btnNewEntry = document.getElementById("btnNewEntry");

/* ===== Home seat card (create dynamically) ===== */
function ensureHomeSeatCard() {
  const pageHome = document.getElementById("pageHome");
  if (!pageHome) return;

  if (document.getElementById("seatCard")) return;

  const firstBlock = pageHome.querySelector(".rounded-3xl");
  if (!firstBlock) return;

  firstBlock.insertAdjacentHTML(
    "afterend",
    `
    <div id="seatCard" class="rounded-3xl border border-pink-500/40 bg-white/5 p-4">
      <div class="flex items-center justify-between">
        <div>
          <div class="text-xs text-white/60">Seats Available</div>
          <div id="seatBadgeHome" class="text-2xl font-extrabold text-green-400">—</div>
        </div>
        <div class="text-right">
          <div class="text-xs text-white/60">Total Seats</div>
          <div class="text-lg font-bold">${TOTAL_SEATS}</div>
        </div>
      </div>
    </div>
    `
  );
}

function updateSeatCard() {
  const seatBadgeHome = document.getElementById("seatBadgeHome");
  if (!seatBadgeHome) return;

  const activeCount = liveRows.filter((r) => !r.exitAt).length;
  const available = Math.max(0, TOTAL_SEATS - activeCount);
  seatBadgeHome.textContent = `${available} / ${TOTAL_SEATS}`;
}

/* ===== Entry button hide/show if user has active entry ===== */
function userHasActiveEntry() {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  return liveRows.some((r) => !r.exitAt && r.createdByUid === uid);
}

function updateEntryButtonVisibility() {
  if (!btnNewEntry) return;
  btnNewEntry.classList.toggle("hidden", userHasActiveEntry());
}

/* ===== Modals open/close ===== */
btnNewEntry?.addEventListener("click", () => openModal("entryModal"));
document.getElementById("closeEntryModal")?.addEventListener("click", () => closeModal("entryModal"));

btnMonthlyReport?.addEventListener("click", () => openModal("reportModal"));
closeReportModal?.addEventListener("click", () => closeModal("reportModal"));
closeReportModal2?.addEventListener("click", () => closeModal("reportModal"));

/* ===== Entry submit ===== */
document.getElementById("entryForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const data = {
    name: document.getElementById("name")?.value?.trim() || "",
    cdc: document.getElementById("cdc")?.value?.trim() || "",
    phone: document.getElementById("phone")?.value?.trim() || "",
    position: document.getElementById("position")?.value?.trim() || "",
    experience: document.getElementById("experience")?.value?.trim() || "",
  };

  if (!data.name || !data.cdc || !data.position || !data.experience) {
    alert("Name, CDC, Position and Experience are required.");
    return;
  }

  try {
    await addEntry(data);
    e.target.reset();
    closeModal("entryModal");
    showPage("Home");
  } catch (err) {
    alert(err.message || "Entry failed");
  }
});

/* ===== Logout ===== */
document.getElementById("btnLogout")?.addEventListener("click", () => logout());

/* ===== Actions ===== */
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;

  const action = btn.dataset.action;
  const id = btn.dataset.id;

  try {
    if (action === "exit") {
      await exitRow(id);
    }

    // ✅ Admin delete
    if (action === "delete") {
      if (!isAdmin) return alert("Admin only");
      const ok = confirm("Delete this row permanently?");
      if (!ok) return;
      await deleteRow(id);
    }
  } catch (err) {
    alert(err.message || "Action failed");
  }
});

/* ===== Search ===== */
searchInput?.addEventListener("input", renderAll);

function statusDot(active) {
  return active
    ? `<span class="inline-flex w-2.5 h-2.5 rounded-full bg-green-400"></span>`
    : `<span class="inline-flex w-2.5 h-2.5 rounded-full bg-white/40"></span>`;
}

function expChip(exp) {
  const v = String(exp || "").toLowerCase();
  if (v === "experienced") {
    return `<span class="inline-flex items-center text-[11px] font-extrabold px-2 py-1 rounded-full border border-pink-500/30 bg-white/5 text-green-400">Experienced</span>`;
  }
  if (v === "fresher") {
    return `<span class="inline-flex items-center text-[11px] font-extrabold px-2 py-1 rounded-full border border-pink-500/30 bg-white/5 text-white/80">Fresher</span>`;
  }
  return `<span class="text-xs text-white/50">—</span>`;
}

function renderAll() {
  const q = (searchInput?.value || "").trim().toLowerCase();

  const rows = !q
    ? liveRows
    : liveRows.filter((r) => {
        return (
          String(r.name || "").toLowerCase().includes(q) ||
          String(r.cdc || "").toLowerCase().includes(q) ||
          String(r.phone || "").toLowerCase().includes(q) ||
          String(r.position || "").toLowerCase().includes(q) ||
          String(r.experience || "").toLowerCase().includes(q)
        );
      });

  renderDesktop(rows);
  renderMobile(rows);
  updateSeatCard();
  updateEntryButtonVisibility();
}

/* ===== Desktop ===== */
function renderDesktop(rows) {
  if (!logTbody) return;
  logTbody.innerHTML = "";

  if (!rows.length) {
    logTbody.innerHTML = `<tr><td colspan="11" class="py-6 px-3 text-white/60 text-center">No data</td></tr>`;
    return;
  }

  rows.forEach((r, i) => {
    const active = !r.exitAt;
    const exitDisabled = !active || r.createdByUid !== auth.currentUser?.uid;

    // ✅ admin delete button
    const deleteBtn = isAdmin
      ? `
        <button
          class="h-9 px-3 rounded-xl font-extrabold border border-pink-500/40 bg-white/5 hover:bg-white/10 text-pink-300"
          data-action="delete" data-id="${r.id}">
          Delete
        </button>
      `
      : "";

    logTbody.insertAdjacentHTML(
      "beforeend",
      `
      <tr class="hover:bg-white/5">
        <td class="py-3 px-3 text-white/70">${i + 1}</td>
        <td class="py-3 px-3">${statusDot(active)}</td>
        <td class="py-3 px-3 font-bold">${escapeHtml(r.name)}</td>
        <td class="py-3 px-3 text-white/70">${escapeHtml(r.cdc)}</td>
        <td class="py-3 px-3">${expChip(r.experience)}</td>
        <td class="py-3 px-3 text-white/70">${escapeHtml(r.phone || "—")}</td>
        <td class="py-3 px-3 text-white/70">${escapeHtml(r.position || "—")}</td>
        <td class="py-3 px-3 text-white/70">${escapeHtml(fmt(r.entryAt))}</td>
        <td class="py-3 px-3 text-white/70">${escapeHtml(fmt(r.exitAt))}</td>
        <td class="py-3 px-3 text-white/70 mono">${escapeHtml(String(r.nightCount ?? 0))}</td>
        <td class="py-3 px-3 flex gap-2">
          <button
            class="h-9 px-3 rounded-xl font-extrabold ${
              exitDisabled ? "opacity-40 cursor-not-allowed bg-white/10" : "bg-green-400 text-black hover:opacity-95"
            }"
            data-action="exit" data-id="${r.id}" ${exitDisabled ? "disabled" : ""}>
            Exit
          </button>
          ${deleteBtn}
        </td>
      </tr>
      `
    );
  });
}

/* ===== Mobile ===== */
function renderMobile(rows) {
  if (!mobileList) return;
  mobileList.innerHTML = "";

  if (!rows.length) {
    mobileList.innerHTML = `<div class="py-8 text-center text-white/60">No data</div>`;
    return;
  }

  rows.forEach((r) => {
    const active = !r.exitAt;
    const canExit = active && r.createdByUid === auth.currentUser?.uid;

    const deleteBtn = isAdmin
      ? `
        <button
          class="w-full h-11 rounded-2xl font-extrabold border border-pink-500/40 bg-white/5 hover:bg-white/10 text-pink-300"
          data-action="delete" data-id="${r.id}">
          Delete
        </button>
      `
      : "";

    mobileList.insertAdjacentHTML(
      "beforeend",
      `
      <div class="rounded-3xl border border-pink-500/40 bg-white/5 p-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="font-extrabold">${escapeHtml(r.name)}</div>
            <div class="mt-1 text-xs text-white/60">
              CDC: <span class="mono font-semibold text-white/80">${escapeHtml(r.cdc)}</span>
            </div>
          </div>
          <div class="flex items-center gap-2">
            ${expChip(r.experience)}
            ${statusDot(active)}
          </div>
        </div>

        <div class="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div class="rounded-2xl border border-pink-500/20 bg-black p-3">
            <div class="text-xs text-white/60">Phone</div>
            <div class="font-bold">${escapeHtml(r.phone || "—")}</div>
          </div>
          <div class="rounded-2xl border border-pink-500/20 bg-black p-3">
            <div class="text-xs text-white/60">Position</div>
            <div class="font-bold">${escapeHtml(r.position || "—")}</div>
          </div>
        </div>

        <div class="mt-3 grid grid-cols-2 gap-2 text-xs text-white/70">
          <div class="rounded-2xl border border-pink-500/20 bg-white/5 p-3">
            <div class="text-white/60">Entry</div>
            <div class="font-semibold">${escapeHtml(fmt(r.entryAt))}</div>
          </div>
          <div class="rounded-2xl border border-pink-500/20 bg-white/5 p-3">
            <div class="text-white/60">Exit</div>
            <div class="font-semibold">${escapeHtml(fmt(r.exitAt))}</div>
          </div>
        </div>

        <div class="mt-3 grid gap-2">
          <button
            class="w-full h-11 rounded-2xl font-extrabold ${
              canExit ? "bg-green-400 text-black" : "opacity-40 cursor-not-allowed bg-white/10"
            }"
            data-action="exit" data-id="${r.id}" ${canExit ? "" : "disabled"}>
            Exit
          </button>
          ${deleteBtn}
        </div>
      </div>
      `
    );
  });
}

/* ===== PDF Export: Main list ===== */
btnExportPdf?.addEventListener("click", () => {
  if (!isAdmin) return alert("Admin only");
  exportMainPdf(liveRows);
});

function exportMainPdf(rows) {
  const JsPDF = window.jspdf?.jsPDF;
  if (!JsPDF) return alert("jsPDF not loaded");

  const pdf = new JsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

  pdf.setFontSize(16);
  pdf.text("SFC Entry & Exit — Main List", 40, 40);

  const body = rows
    .slice()
    .reverse()
    .map((r, i) => [
      String(i + 1),
      r.name || "",
      r.cdc || "",
      r.experience || "",
      r.phone || "",
      r.position || "",
      fmt(r.entryAt),
      fmt(r.exitAt),
      String(r.nightCount ?? 0),
    ]);

  pdf.autoTable({
    startY: 70,
    head: [["#", "Name", "CDC", "Exp", "Phone", "Position", "Entry", "Exit", "Night"]],
    body: body.length ? body : [["", "No data", "", "", "", "", "", "", ""]],
    styles: { fontSize: 8, cellPadding: 5 },
    headStyles: { fillColor: [20, 20, 20] },
    margin: { left: 40, right: 40 },
  });

  pdf.save("SFC_Main_List.pdf");
}

/* ===== Monthly report ===== */
let reportRowsCache = [];
let personRowsCache = [];
let reportTitleCache = "";

function setDefaultReportMonthYear() {
  if (!reportMonth || !reportYear) return;
  const now = new Date();
  reportMonth.value = String(now.getMonth());
  reportYear.value = String(now.getFullYear());
}
setDefaultReportMonthYear();

btnGenerateReport?.addEventListener("click", async () => {
  if (!isAdmin) return alert("Admin only");
  await generateMonthlyReport();
});

btnReportPdf?.addEventListener("click", () => {
  if (!isAdmin) return alert("Admin only");
  if (!reportTitleCache) return alert("Click Generate first");
  exportMonthlyReportPdf();
});

async function generateMonthlyReport() {
  if (!reportMonth || !reportYear) return;

  const m = Number(reportMonth.value);
  const y = Number(reportYear.value);

  const start = new Date(y, m, 1, 0, 0, 0, 0);
  const next = new Date(y, m + 1, 1, 0, 0, 0, 0);

  const exited = liveRows
    .filter((r) => {
      const d = r.exitAt?.toDate ? r.exitAt.toDate() : null;
      return d && d >= start && d < next;
    })
    .slice()
    .sort((a, b) => a.exitAt.toDate() - b.exitAt.toDate());

  reportRowsCache = exited;
  reportTitleCache = `${start.toLocaleString("en-US", { month: "long" })} ${y}`;

  const totalExits = exited.length;
  const totalNights = exited.reduce((s, r) => s + Number(r.nightCount || 0), 0);
  const avg = totalExits ? totalNights / totalExits : 0;

  if (sumExits) sumExits.textContent = String(totalExits);
  if (sumNights) sumNights.textContent = String(totalNights);
  if (sumAvg) sumAvg.textContent = avg.toFixed(2);

  const map = new Map();
  for (const r of exited) {
    const key = (r.cdc || "").trim() || "(No CDC)";
    if (!map.has(key)) map.set(key, { name: r.name || "", cdc: key, visits: 0, nights: 0 });
    const o = map.get(key);
    o.visits += 1;
    o.nights += Number(r.nightCount || 0);
    if (r.name) o.name = r.name;
  }
  const people = Array.from(map.values()).sort((a, b) => b.nights - a.nights);
  personRowsCache = people;

  if (sumTop) {
    sumTop.textContent = people.length ? `${people[0].name} (${people[0].cdc}) • ${people[0].nights} nights` : "—";
  }

  if (reportTbody) {
    reportTbody.innerHTML = "";
    if (!exited.length) {
      reportTbody.innerHTML = `<tr><td colspan="10" class="py-6 px-3 text-white/60 text-center">No exited rows for this month</td></tr>`;
    } else {
      exited.forEach((r, i) => {
        reportTbody.insertAdjacentHTML(
          "beforeend",
          `
          <tr class="hover:bg-white/5">
            <td class="py-3 px-3 text-white/70">${i + 1}</td>
            <td class="py-3 px-3 font-bold">${escapeHtml(r.name)}</td>
            <td class="py-3 px-3 text-white/70">${escapeHtml(r.cdc)}</td>
            <td class="py-3 px-3 text-white/70">${escapeHtml(r.phone || "—")}</td>
            <td class="py-3 px-3 text-white/70">${escapeHtml(r.reference || "—")}</td>
            <td class="py-3 px-3 text-white/70">${escapeHtml(r.position || "—")}</td>
            <td class="py-3 px-3 text-white/70">${escapeHtml(r.experience || "—")}</td>
            <td class="py-3 px-3 text-white/70">${escapeHtml(fmt(r.entryAt))}</td>
            <td class="py-3 px-3 text-white/70">${escapeHtml(fmt(r.exitAt))}</td>
            <td class="py-3 px-3 text-white/70 mono">${escapeHtml(String(r.nightCount || 0))}</td>
          </tr>
          `
        );
      });
    }
  }

  if (personTbody) {
    personTbody.innerHTML = "";
    if (!people.length) {
      personTbody.innerHTML = `<tr><td colspan="5" class="py-6 px-3 text-white/60 text-center">No data</td></tr>`;
    } else {
      people.forEach((p, i) => {
        personTbody.insertAdjacentHTML(
          "beforeend",
          `
          <tr class="hover:bg-white/5">
            <td class="py-3 px-3 text-white/70">${i + 1}</td>
            <td class="py-3 px-3 font-bold">${escapeHtml(p.name)}</td>
            <td class="py-3 px-3 text-white/70">${escapeHtml(p.cdc)}</td>
            <td class="py-3 px-3 text-white/70 mono">${p.visits}</td>
            <td class="py-3 px-3 text-white/70 mono">${p.nights}</td>
          </tr>
          `
        );
      });
    }
  }

  if (reportStatus) reportStatus.textContent = `Report ready: ${reportTitleCache}`;
}

function exportMonthlyReportPdf() {
  const JsPDF = window.jspdf?.jsPDF;
  if (!JsPDF) return alert("jsPDF not loaded");

  const pdf = new JsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

  pdf.setFontSize(16);
  pdf.text(`SFC Monthly Report — ${reportTitleCache} (Exit Date)`, 40, 40);

  const rows = reportRowsCache || [];
  const people = personRowsCache || [];

  const totalExits = rows.length;
  const totalNights = rows.reduce((s, r) => s + Number(r.nightCount || 0), 0);
  const avg = totalExits ? totalNights / totalExits : 0;

  pdf.setFontSize(10);
  pdf.text(`Total Exits: ${totalExits}   Total Nights: ${totalNights}   Avg: ${avg.toFixed(2)}`, 40, 60);

  const body1 = rows.map((r, i) => [
    String(i + 1),
    r.name || "",
    r.cdc || "",
    r.position || "",
    r.experience || "",
    fmt(r.entryAt),
    fmt(r.exitAt),
    String(r.nightCount || 0),
  ]);

  pdf.autoTable({
    startY: 75,
    head: [["#", "Name", "CDC", "Position", "Exp", "Entry", "Exit", "Night"]],
    body: body1.length ? body1 : [["", "No data", "", "", "", "", "", ""]],
    styles: { fontSize: 8, cellPadding: 5 },
    headStyles: { fillColor: [20, 20, 20] },
    margin: { left: 40, right: 40 },
  });

  const nextY = (pdf.lastAutoTable?.finalY || 280) + 20;

  const body2 = people.map((p, i) => [String(i + 1), p.name || "", p.cdc || "", String(p.visits || 0), String(p.nights || 0)]);

  pdf.autoTable({
    startY: nextY,
    head: [["#", "Name", "CDC", "Visits", "Total Nights"]],
    body: body2.length ? body2 : [["", "No data", "", "", ""]],
    styles: { fontSize: 8, cellPadding: 5 },
    headStyles: { fillColor: [20, 20, 20] },
    margin: { left: 40, right: 40 },
  });

  pdf.save(`SFC_Monthly_Report_${reportTitleCache.replaceAll(" ", "_")}.pdf`);
}

/* ===== Auth state ===== */
onAuthStateChanged(auth, async (user) => {
  if (user) {
    authScreen.classList.add("hidden");
    appShell.classList.remove("hidden");

    // ✅ Admin check
    try {
      isAdmin = await checkIsAdmin(user.email);
    } catch {
      isAdmin = false;
    }

    if (topUserType) {
      topUserType.classList.remove("hidden");
      topUserType.textContent = isAdmin ? "Admin" : "General";
    }

    if (accountEmail) accountEmail.textContent = user.email;
    if (accountType) accountType.textContent = isAdmin ? "Admin" : "General";

    if (adminToolsWrap) adminToolsWrap.classList.toggle("hidden", !isAdmin);

    ensureHomeSeatCard();

    unsub?.();
    unsub = listenLogs(
      (rows) => {
        liveRows = rows;
        renderAll();
      },
      (err) => alert(err.message || "Listen failed")
    );

    showPage("Home");
  } else {
    authScreen.classList.remove("hidden");
    appShell.classList.add("hidden");

    topUserType?.classList.add("hidden");
    adminToolsWrap?.classList.add("hidden");

    closeModal("entryModal");
    closeModal("reportModal");

    unsub?.();
    unsub = null;
    liveRows = [];
  }
});