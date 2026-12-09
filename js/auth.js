// =========================================================
// Logic for index.html (the login screen) only.
// =========================================================

import {
  auth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  sendPasswordResetEmail
} from "./firebase-init.js";

const form = document.getElementById("login-form");
const emailInput = document.getElementById("login-email");
const passwordInput = document.getElementById("login-password");
const errorBox = document.getElementById("login-error");
const submitBtn = document.getElementById("login-submit");
const forgotBtn = document.getElementById("forgot-password");

// If already logged in, skip straight to the dashboard.
onAuthStateChanged(auth, (user) => {
  if (user) window.location.href = "main.html";
});

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.add("visible");
}

function clearError() {
  errorBox.classList.remove("visible");
  errorBox.textContent = "";
}

function friendlyAuthError(code) {
  switch (code) {
    case "auth/invalid-email":
      return "That email address doesn't look right.";
    case "auth/user-not-found":
    case "auth/invalid-credential":
    case "auth/wrong-password":
      return "Email or password is incorrect.";
    case "auth/too-many-requests":
      return "Too many attempts. Try again in a bit.";
    default:
      return "Couldn't log in. Please try again.";
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError();
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showError("Enter your email and password.");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Logging in…";

  try {
    await signInWithEmailAndPassword(auth, email, password);
    // onAuthStateChanged above will redirect.
  } catch (err) {
    showError(friendlyAuthError(err.code));
    submitBtn.disabled = false;
    submitBtn.textContent = "Log in";
  }
});

forgotBtn.addEventListener("click", async () => {
  clearError();
  const email = emailInput.value.trim();
  if (!email) {
    showError("Type your email above first, then tap \"Forgot password\".");
    return;
  }
  try {
    await sendPasswordResetEmail(auth, email);
    showError("Password reset email sent. Check your inbox.");
  } catch (err) {
    showError(friendlyAuthError(err.code));
  }
});
