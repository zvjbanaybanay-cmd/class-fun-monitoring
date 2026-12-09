// =========================================================
// Logic for expenses.html (the "Expenses" tab).
// Two views in one page: list of expense events (budgets),
// and the detail view for one event (itemized spending).
// =========================================================

import { requireLogin, wireLogoutButton } from "./page-guard.js";
import {
  db, collection, doc, addDoc, deleteDoc,
  getDocs, getDoc, query, orderBy, serverTimestamp
} from "./firebase-init.js";
import { formatPesoShort, percentOf, progressFillClass, escapeHtml, formatDate, todayISO } from "./utils.js";

// ---------- DOM refs ----------
const listView = document.getElementById("event-list-view");
const detailView = document.getElementById("event-detail-view");
const eventListEl = document.getElementById("event-list");

const detailTitle = document.getElementById("detail-title");
const detailProgressRow = document.getElementById("detail-progress-row");
const detailProgressFill = document.getElementById("detail-progress-fill");
const detailSub = document.getElementById("detail-sub");
const alertBanner = document.getElementById("alert-banner");
const backBtn = document.getElementById("back-to-list");
const itemsListEl = document.getElementById("items-list");

const newEventSheet = document.getElementById("new-event-sheet");
const newEventForm = document.getElementById("new-event-form");
const openNewEventBtn = document.getElementById("open-new-event");
const cancelNewEventBtn = document.getElementById("cancel-new-event");

const newItemSheet = document.getElementById("new-item-sheet");
const newItemForm = document.getElementById("new-item-form");
const openNewItemBtn = document.getElementById("open-new-item");
const cancelNewItemBtn = document.getElementById("cancel-new-item");

let currentEventId = null;
let currentEvent = null;

// ---------- View switching ----------

function showList() {
  currentEventId = null;
  currentEvent = null;
  listView.classList.remove("hidden");
  detailView.classList.add("hidden");
  history.replaceState(null, "", "expenses.html");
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
  const snap = await getDocs(query(collection(db, "expenseEvents"), orderBy("createdAt", "desc")));
  if (snap.empty) {
    eventListEl.innerHTML = `
      <div class="empty-state">
        <div class="big">💸</div>
        <p>No expense events yet. Tap + to set a budget, like "Intrams Snacks — ₱3,000".</p>
      </div>`;
    return;
  }

  const rows = [];
  for (const eventDoc of snap.docs) {
    const event = eventDoc.data();
    const itemsSnap = await getDocs(collection(db, "expenseEvents", eventDoc.id, "items"));
    let spent = 0;
    itemsSnap.forEach((i) => { spent += Number(i.data().amount) || 0; });
    const percent = percentOf(spent, event.budget);
    rows.push({ id: eventDoc.id, title: event.title, budget: event.budget, spent, percent });
  }

  eventListEl.innerHTML = rows.map((row) => `
    <div class="event-row" data-id="${row.id}">
      <div class="event-row-body">
        <div class="event-row-top">
          <h3>${escapeHtml(row.title)}</h3>
          <span class="meta">${row.percent}%</span>
        </div>
        <div class="progress-track">
          <div class="${progressFillClass(row.percent, true)}" style="width:${row.percent}%"></div>
        </div>
        <div class="meta" style="margin-top:6px;">${formatPesoShort(row.spent)} of ${formatPesoShort(row.budget)} spent</div>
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
      if (!confirm(`Delete "${title}"? This also deletes all logged expenses under it. This cannot be undone.`)) return;
      await deleteExpenseEvent(row.dataset.id);
      loadEventList();
    });
  });
}

async function deleteExpenseEvent(eventId) {
  const itemsSnap = await getDocs(collection(db, "expenseEvents", eventId, "items"));
  await Promise.all(itemsSnap.docs.map((i) => deleteDoc(i.ref)));
  await deleteDoc(doc(db, "expenseEvents", eventId));
}

// ---------- Create expense event ----------

openNewEventBtn.addEventListener("click", () => newEventSheet.classList.remove("hidden"));
cancelNewEventBtn.addEventListener("click", () => newEventSheet.classList.add("hidden"));

newEventForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = document.getElementById("new-event-title").value.trim();
  const budget = Number(document.getElementById("new-event-budget").value);
  const alertThreshold = Number(document.getElementById("new-event-alert").value) || 80;
  if (!title || !budget) return;

  await addDoc(collection(db, "expenseEvents"), {
    title,
    budget,
    alertThreshold,
    active: true,
    createdAt: serverTimestamp()
  });

  newEventForm.reset();
  newEventSheet.classList.add("hidden");
  loadEventList();
});

// ---------- Event detail: itemized expenses ----------

async function loadEventDetail(eventId) {
  const eventSnap = await getDoc(doc(db, "expenseEvents", eventId));
  if (!eventSnap.exists()) { showList(); return; }
  currentEvent = eventSnap.data();

  detailTitle.textContent = currentEvent.title;

  const itemsSnap = await getDocs(query(collection(db, "expenseEvents", eventId, "items"), orderBy("date", "desc")));
  const items = itemsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const spent = items.reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
  const budget = Number(currentEvent.budget) || 0;
  const percent = percentOf(spent, budget);
  const threshold = Number(currentEvent.alertThreshold) || 80;

  detailProgressFill.className = progressFillClass(percent, true);
  detailProgressFill.style.width = percent + "%";
  detailProgressRow.querySelector(".value").textContent = percent + "%";
  detailSub.textContent = `${formatPesoShort(spent)} spent of ${formatPesoShort(budget)} budget`;

  if (percent >= 100) {
    alertBanner.textContent = `⚠️ Over budget by ${formatPesoShort(spent - budget)}.`;
    alertBanner.className = "alert-banner";
    alertBanner.classList.remove("hidden");
  } else if (percent >= threshold) {
    alertBanner.textContent = `⚠️ Nearing budget — ${formatPesoShort(budget - spent)} left.`;
    alertBanner.className = "alert-banner warn";
    alertBanner.classList.remove("hidden");
  } else {
    alertBanner.classList.add("hidden");
  }

  if (items.length === 0) {
    itemsListEl.innerHTML = `<div class="empty-state"><p>No expenses logged yet.</p></div>`;
  } else {
    itemsListEl.innerHTML = items.map((item) => `
      <div class="expense-item" data-id="${item.id}">
        <div>
          <div class="desc">${escapeHtml(item.description)}</div>
          <div class="date">${formatDate(item.date)}</div>
        </div>
        <div style="display:flex; align-items:center; gap:10px;">
          <span class="amt">${formatPesoShort(item.amount)}</span>
          <button class="icon-btn remove-item-btn" title="Remove">✕</button>
        </div>
      </div>
    `).join("");

    itemsListEl.querySelectorAll(".remove-item-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const itemId = btn.closest(".expense-item").dataset.id;
        await deleteDoc(doc(db, "expenseEvents", eventId, "items", itemId));
        loadEventDetail(eventId);
      });
    });
  }
}

// ---------- Add expense item ----------

openNewItemBtn.addEventListener("click", () => {
  document.getElementById("new-item-date").value = todayISO();
  newItemSheet.classList.remove("hidden");
});
cancelNewItemBtn.addEventListener("click", () => newItemSheet.classList.add("hidden"));

newItemForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const description = document.getElementById("new-item-desc").value.trim();
  const amount = Number(document.getElementById("new-item-amount").value);
  const date = document.getElementById("new-item-date").value || todayISO();
  if (!description || !amount || !currentEventId) return;

  await addDoc(collection(db, "expenseEvents", currentEventId, "items"), {
    description,
    amount,
    date
  });

  newItemForm.reset();
  newItemSheet.classList.add("hidden");
  loadEventDetail(currentEventId);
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
