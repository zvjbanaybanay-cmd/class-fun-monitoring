// =========================================================
// Include this on every page EXCEPT index.html.
// Redirects to the login screen if nobody is logged in,
// and wires up the logout button if the page has one.
// =========================================================

import { auth, onAuthStateChanged, signOut } from "./firebase-init.js";

export function requireLogin() {
  return new Promise((resolve) => {
    onAuthStateChanged(auth, (user) => {
      if (!user) {
        window.location.href = "index.html";
      } else {
        resolve(user);
      }
    });
  });
}

export function wireLogoutButton() {
  const btn = document.getElementById("logout-btn");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    await signOut(auth);
    window.location.href = "index.html";
  });
}
