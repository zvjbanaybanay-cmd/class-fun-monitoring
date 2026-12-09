// =========================================================
// Logic for student.html (the "Student" tab).
// Two views in one page: the list of contribution events,
// and the detail view for one event (payment tracking).
// =========================================================

import { requireLogin, wireLogoutButton } from "./page-guard.js";
import {
  db, collection, doc, addDoc, setDoc, updateDoc, deleteDoc,
  getDocs, getDoc, query, orderBy, serverTimestamp
} from "./firebase-init.js";
import { formatPesoShort, percentOf, progressFillClass, escapeHtml, todayISO } from "./utils.js";

// ---------- DOM refs ----------
const listView = document.getElementById("event-list-view");
const detailView = document.getElementById("event-detail-view");
const eventListEl = document.getElementById("event-list");

const detailTitle = document.getElementById("detail-title");
const detailProgressRow = document.getElementById("detail-progress-row");
const detailProgressFill = document.getElementById("detail-progress-fill");
const detailSub = document.getElementById("detail-sub");
const backBtn = document.getElementById("back-to-list");
const groupsEl = document.getElementById("student-groups");

const newEventSheet = document.getElementById("new-event-sheet");
const newEventForm = document.getElementById("new-event-form");
const openNewEventBtn = document.getElementById("open-new-event");
const cancelNewEventBtn = document.getElementById("cancel-new-event");

const addNameSheet = document.getElementById("add-name-sheet");
const addNameForm = document.getElementById("add-name-form");
const openAddNameBtn = document.getElementById("open-add-name");
const cancelAddNameBtn = document.getElementById("cancel-add-name");

const manageRosterSheet = document.getElementById("manage-roster-sheet");
const openManageRosterBtn = document.getElementById("open-manage-roster");
const closeManageRosterBtn = document.getElementById("close-manage-roster");
const rosterListEl = document.getElementById("roster-list");
const addRosterForm = document.getElementById("add-roster-form");

let currentEventId = null;
let currentEvent = null;

// ---------- View switching ----------

function showList() {
  currentEventId = null;
  currentEvent = null;
  listView.classList.remove("hidden");
  detailView.classList.add("hidden");
  history.replaceState(null, "", "student.html");
  loadEventList();
}

function showDetail(eventId) {
  currentEventId = eventId;
  listView.classList.add("hidden");
  detailView.classList.remove("hidden");
  loadEventDetail(eventId);
}

backBtn.addEventListener("click", showList);

// ---------- Event list ----------

async function loadEventList() {
  const snap = await getDocs(query(collection(db, "contributionEvents"), orderBy("createdAt", "desc")));
  if (snap.empty) {
    eventListEl.innerHTML = `
      <div class="empty-state">
        <div class="big">🎓</div>
        <p>No contribution events yet. Tap + to create one, like "Field Trip Fund — ₱500 per student".</p>
      </div>`;
    return;
  }

  const rows = [];
  for (const eventDoc of snap.docs) {
    const event = eventDoc.data();
    const paymentsSnap = await getDocs(collection(db, "contributionEvents", eventDoc.id, "payments"));
    let collected = 0;
    paymentsSnap.forEach((p) => { collected += Number(p.data().amountPaid) || 0; });

    const rosterSnap = await getDocs(collection(db, "roster"));
    const activeStudentCount = rosterSnap.docs.filter((d) => d.data().active !== false).length;
    const expected = (Number(event.amountPerStudent) || 0) * (activeStudentCount || 1);
    const percent = percentOf(collected, expected);

    rows.push({ id: eventDoc.id, title: event.title, amount: event.amountPerStudent, collected, expected, percent });
  }

  eventListEl.innerHTML = rows.map((row) => `
    <div class="event-row" data-id="${row.id}">
      <div class="event-row-body">
        <div class="event-row-top">
          <h3>${escapeHtml(row.title)}</h3>
          <span class="meta">${row.percent}%</span>
        </div>
        <div class="progress-track">
          <div class="${progressFillClass(row.percent, false)}" style="width:${row.percent}%"></div>
        </div>
        <div class="meta" style="margin-top:6px;">${formatPesoShort(row.collected)} of ${formatPesoShort(row.expected)} · ₱${row.amount}/student</div>
      </div>
      <button class="icon-btn delete-event-btn" title="Delete event">🗑️</button>
    </div>
  `).join("");

  eventListEl.querySelectorAll(".event-row-body").forEach((el) => {
    el.addEventListener("click", () => showDetail(el.closest(".event-row").dataset.id));
  });

  eventListEl.querySelectorAll(".delete-event-btn").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const row = btn.closest(".event-row");
      const title = row.querySelector("h3").textContent;
      if (!confirm(`Delete "${title}"? This also deletes all payment records for this event. This cannot be undone.`)) return;
      await deleteContributionEvent(row.dataset.id);
      loadEventList();
    });
  });
}

async function deleteContributionEvent(eventId) {
  const paymentsSnap = await getDocs(collection(db, "contributionEvents", eventId, "payments"));
  await Promise.all(paymentsSnap.docs.map((p) => deleteDoc(p.ref)));
  await deleteDoc(doc(db, "contributionEvents", eventId));
}

// ---------- Create event ----------

openNewEventBtn.addEventListener("click", () => newEventSheet.classList.remove("hidden"));
cancelNewEventBtn.addEventListener("click", () => newEventSheet.classList.add("hidden"));

newEventForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = document.getElementById("new-event-title").value.trim();
  const amount = Number(document.getElementById("new-event-amount").value);
  if (!title || !amount) return;

  await addDoc(collection(db, "contributionEvents"), {
    title,
    amountPerStudent: amount,
    active: true,
    createdAt: serverTimestamp()
  });

  newEventForm.reset();
  newEventSheet.classList.add("hidden");
  loadEventList();
});

// ---------- Event detail: roster + payments ----------

async function loadEventDetail(eventId) {
  const eventSnap = await getDoc(doc(db, "contributionEvents", eventId));
  if (!eventSnap.exists()) { showList(); return; }
  currentEvent = eventSnap.data();

  detailTitle.textContent = currentEvent.title;

  const [rosterSnap, paymentsSnap] = await Promise.all([
    getDocs(collection(db, "roster")),
    getDocs(collection(db, "contributionEvents", eventId, "payments"))
  ]);

  const paymentsById = {};
  paymentsSnap.forEach((p) => { paymentsById[p.id] = { id: p.id, ...p.data() }; });

  const rosterStudents = rosterSnap.docs
    .filter((d) => d.data().active !== false)
    .map((d) => ({ id: d.id, name: d.data().name, fromRoster: true }));

  const rosterIds = new Set(rosterStudents.map((s) => s.id));
  const extraStudents = Object.values(paymentsById)
    .filter((p) => !rosterIds.has(p.id))
    .map((p) => ({ id: p.id, name: p.studentName, fromRoster: false }));

  const allStudents = [...rosterStudents, ...extraStudents].map((s) => {
    const payment = paymentsById[s.id];
    const amountPaid = payment ? Number(payment.amountPaid) || 0 : 0;
    return { ...s, amountPaid };
  });

  allStudents.sort((a, b) => a.name.localeCompare(b.name));

  const amountPerStudent = Number(currentEvent.amountPerStudent) || 0;
  const paid = allStudents.filter((s) => s.amountPaid >= amountPerStudent && amountPerStudent > 0);
  const partial = allStudents.filter((s) => s.amountPaid > 0 && s.amountPaid < amountPerStudent);
  const unpaid = allStudents.filter((s) => s.amountPaid <= 0);

  const totalCollected = allStudents.reduce((sum, s) => sum + s.amountPaid, 0);
  const totalExpected = amountPerStudent * (allStudents.length || 1);
  const percent = percentOf(totalCollected, totalExpected);

  detailProgressFill.className = progressFillClass(percent, false);
  detailProgressFill.style.width = percent + "%";
  detailProgressRow.querySelector(".value").textContent = percent + "%";
  detailSub.textContent = `${formatPesoShort(totalCollected)} collected of ${formatPesoShort(totalExpected)} · ₱${amountPerStudent}/student`;

  groupsEl.innerHTML =
    renderGroup("✅ Fully paid", paid, amountPerStudent) +
    renderGroup("🟡 Partially paid", partial, amountPerStudent) +
    renderGroup("⬜ Not yet paid", unpaid, amountPerStudent);

  wireStudentRowEvents(eventId, amountPerStudent);
}

function renderGroup(label, students, amountPerStudent) {
  if (students.length === 0) {
    return `<div class="student-group-label">${label} <span class="count">0</span></div>`;
  }
  return `
    <div class="student-group-label">${label} <span class="count">${students.length}</span></div>
    ${students.map((s) => {
      const isPaid = s.amountPaid >= amountPerStudent && amountPerStudent > 0;
      return `
      <div class="student-row" data-student-id="${s.id}" data-student-name="${escapeHtml(s.name)}">
        <span class="name">${escapeHtml(s.name)}</span>
        <span class="amount-cell">
          ${isPaid
            ? `<span class="amount-paid">${formatPesoShort(s.amountPaid)}</span>`
            : `<input class="partial-input" type="number" min="0" step="1" placeholder="₱ amount" value="${s.amountPaid > 0 ? s.amountPaid : ""}">`
          }
        </span>
        <button class="check-btn ${isPaid ? "checked" : ""}" title="Mark fully paid">✓</button>
      </div>`;
    }).join("")}
  `;
}

function wireStudentRowEvents(eventId, amountPerStudent) {
  groupsEl.querySelectorAll(".student-row").forEach((row) => {
    const studentId = row.dataset.studentId;
    const studentName = row.dataset.studentName;
    const checkBtn = row.querySelector(".check-btn");
    const partialInput = row.querySelector(".partial-input");

    checkBtn.addEventListener("click", async () => {
      const isChecked = checkBtn.classList.contains("checked");
      const newAmount = isChecked ? 0 : amountPerStudent;
      await savePayment(eventId, studentId, studentName, newAmount);
      loadEventDetail(eventId);
    });

    if (partialInput) {
      partialInput.addEventListener("change", async () => {
        const value = Number(partialInput.value) || 0;
        await savePayment(eventId, studentId, studentName, value);
        loadEventDetail(eventId);
      });
    }
  });
}
async function savePayment(eventId, studentId, studentName, amountPaid) {
  await setDoc(doc(db, "contributionEvents", eventId, "payments", studentId), {
    studentName,
    amountPaid,
    updatedAt: serverTimestamp()
  }, { merge: true });
}

// ---------- Add extra name to this event ----------

openAddNameBtn.addEventListener("click", () => addNameSheet.classList.remove("hidden"));
cancelAddNameBtn.addEventListener("click", () => addNameSheet.classList.add("hidden"));

addNameForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("add-name-input").value.trim();
  if (!name || !currentEventId) return;

  await addDoc(collection(db, "contributionEvents", currentEventId, "payments"), {
    studentName: name,
    amountPaid: 0,
    updatedAt: serverTimestamp()
  });

  addNameForm.reset();
  addNameSheet.classList.add("hidden");
  loadEventDetail(currentEventId);
});

// ---------- Manage class roster ----------

openManageRosterBtn.addEventListener("click", () => {
  manageRosterSheet.classList.remove("hidden");
  loadRosterManager();
});
closeManageRosterBtn.addEventListener("click", () => manageRosterSheet.classList.add("hidden"));

async function loadRosterManager() {
  const snap = await getDocs(query(collection(db, "roster"), orderBy("name")));
  if (snap.empty) {
    rosterListEl.innerHTML = `<div class="empty-state"><p>No students yet. Add your class list below.</p></div>`;
    return;
  }
  rosterListEl.innerHTML = snap.docs.map((d) => {
    const student = d.data();
    return `
      <div class="student-row" data-id="${d.id}">
        <span class="name">${escapeHtml(student.name)}</span>
        <button class="btn btn-ghost remove-roster-btn">Remove</button>
      </div>`;
  }).join("");

  rosterListEl.querySelectorAll(".remove-roster-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.closest(".student-row").dataset.id;
      await deleteDoc(doc(db, "roster", id));
      loadRosterManager();
    });
  });
}

addRosterForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("add-roster-input");
  const name = input.value.trim();
  if (!name) return;
  await addDoc(collection(db, "roster"), { name, active: true });
  input.value = "";
  loadRosterManager();
});

// ---------- Init ----------

(async function init() {
  await requireLogin();
  wireLogoutButton();

  const params = new URLSearchParams(window.location.search);
  const openId = params.get("open");
  if (openId) {
    showDetail(openId);
  } else {
    showList();
  }
})();
