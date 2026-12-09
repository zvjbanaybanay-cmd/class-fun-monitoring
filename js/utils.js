// =========================================================
// Small shared helpers. No Firebase calls live here —
// just formatting and plain logic reused across pages.
// =========================================================

/** Format a number as Philippine peso, e.g. 1250 -> "₱1,250.00" */
export function formatPeso(amount) {
  const n = Number(amount) || 0;
  return "₱" + n.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/** Format a number as peso with no decimals, e.g. 1250 -> "₱1,250" */
export function formatPesoShort(amount) {
  const n = Number(amount) || 0;
  return "₱" + Math.round(n).toLocaleString("en-PH");
}

/** Given amount paid vs amount owed, return "paid" | "partial" | "unpaid" */
export function paymentStatus(amountPaid, amountOwed) {
  const paid = Number(amountPaid) || 0;
  const owed = Number(amountOwed) || 0;
  if (paid <= 0) return "unpaid";
  if (paid >= owed) return "paid";
  return "partial";
}

/** Percentage (0-100, capped) of collected vs expected, or spent vs budget */
export function percentOf(part, whole) {
  const w = Number(whole) || 0;
  if (w <= 0) return 0;
  return Math.min(100, Math.round((Number(part) / w) * 100));
}

/** Build a progress bar's fill class based on status */
export function progressFillClass(percent, isExpense) {
  if (isExpense) {
    if (percent >= 100) return "progress-fill over";
    if (percent >= 80) return "progress-fill partial";
    return "progress-fill";
  }
  if (percent >= 100) return "progress-fill";
  if (percent > 0) return "progress-fill partial";
  return "progress-fill";
}

/** Format a Firestore Timestamp or Date into "Mon D, YYYY" */
export function formatDate(value) {
  if (!value) return "";
  const d = value.toDate ? value.toDate() : new Date(value);
  return d.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}

/** Today as yyyy-mm-dd for <input type="date"> defaults */
export function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

/** Simple escape for inserting text into innerHTML safely */
export function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
