// =========================================================
// Logic for main.html (the dashboard / "Main" tab).
// Reads contribution events + expense events and shows
// combined totals plus a list of everything active.
// =========================================================

import { requireLogin, wireLogoutButton } from "./page-guard.js";
import { db, collection, getDocs, query, orderBy } from "./firebase-init.js";
import { formatPesoShort, percentOf, progressFillClass } from "./utils.js";

const collectedEl = document.getElementById("stat-collected");
const expectedEl = document.getElementById("stat-expected");
const spentEl = document.getElementById("stat-spent");
const balanceEl = document.getElementById("stat-balance");
const eventsListEl = document.getElementById("active-events-list");

async function loadDashboard() {
  const [contribSnap, expenseSnap] = await Promise.all([
    getDocs(query(collection(db, "contributionEvents"), orderBy("createdAt", "desc"))),
    getDocs(query(collection(db, "expenseEvents"), orderBy("createdAt", "desc")))
  ]);

  let totalExpected = 0;
  let totalCollected = 0;
  const contribRows = [];

  for (const eventDoc of contribSnap.docs) {
    const event = eventDoc.data();
    if (event.active === false) continue;

    const paymentsSnap = await getDocs(collection(db, "contributionEvents", eventDoc.id, "payments"));
    let collected = 0;
    paymentsSnap.forEach((p) => { collected += Number(p.data().amountPaid) || 0; });

    const rosterSnap = await getDocs(collection(db, "roster"));
    const activeStudentCount = rosterSnap.docs.filter((d) => d.data().active !== false).length;
    const expected = (Number(event.amountPerStudent) || 0) * (activeStudentCount || paymentsSnap.size);

    totalExpected += expected;
    totalCollected += collected;

    contribRows.push({
      type: "student",
      id: eventDoc.id,
      title: event.title,
      percent: percentOf(collected, expected),
      sub: `${formatPesoShort(collected)} of ${formatPesoShort(expected)} collected`
    });
  }

  let totalBudget = 0;
  let totalSpent = 0;
  const expenseRows = [];

  for (const eventDoc of expenseSnap.docs) {
    const event = eventDoc.data();
    if (event.active === false) continue;

    const itemsSnap = await getDocs(collection(db, "expenseEvents", eventDoc.id, "items"));
    let spent = 0;
    itemsSnap.forEach((i) => { spent += Number(i.data().amount) || 0; });

    totalBudget += Number(event.budget) || 0;
    totalSpent += spent;

    expenseRows.push({
      type: "expense",
      id: eventDoc.id,
      title: event.title,
      percent: percentOf(spent, event.budget),
      sub: `${formatPesoShort(spent)} of ${formatPesoShort(event.budget)} budget used`
    });
  }

  collectedEl.textContent = formatPesoShort(totalCollected);
  expectedEl.textContent = formatPesoShort(totalExpected);
  spentEl.textContent = formatPesoShort(totalSpent);

  const balance = totalCollected - totalSpent;
  balanceEl.textContent = formatPesoShort(balance);
  balanceEl.parentElement.classList.toggle("negative", balance < 0);
  balanceEl.parentElement.classList.toggle("positive", balance >= 0);

  renderEventsList([...contribRows, ...expenseRows]);
}

function renderEventsList(rows) {
  if (rows.length === 0) {
    eventsListEl.innerHTML = `
      <div class="empty-state">
        <div class="big">🗂️</div>
        <p>No active events yet. Create one from the Student or Expenses tab.</p>
      </div>`;
    return;
  }

  eventsListEl.innerHTML = rows.map((row) => {
    const href = row.type === "student"
      ? `student.html?open=${row.id}`
      : `expenses.html?open=${row.id}`;
    const icon = row.type === "student" ? "🎓" : "💸";
    const fillClass = progressFillClass(row.percent, row.type === "expense");
    return `
      <a class="event-row" href="${href}" style="text-decoration:none;">
        <div class="event-row-top">
          <h3>${icon} ${row.title}</h3>
          <span class="meta">${row.percent}%</span>
        </div>
        <div class="progress-track">
          <div class="${fillClass}" style="width:${row.percent}%"></div>
        </div>
        <div class="meta" style="margin-top:6px;">${row.sub}</div>
      </a>`;
  }).join("");
}

(async function init() {
  await requireLogin();
  wireLogoutButton();
  loadDashboard().catch((err) => {
    console.error(err);
    eventsListEl.innerHTML = `<div class="empty-state"><p>Couldn't load data. Check your connection.</p></div>`;
  });
})();
