import { auth } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";

function show(el, msg, ok = false) {
  if (!el) return;
  el.textContent = msg || "";
  el.className = ok ? "text-sm text-green-400" : "text-sm text-pink-300";
}

function friendly(err) {
  const code = err?.code || "unknown";
  // show exact code for mobile debugging
  let msg = "";

  if (code === "auth/invalid-credential") msg = "Wrong email or password.";
  else if (code === "auth/user-not-found") msg = "No account found for this email.";
  else if (code === "auth/wrong-password") msg = "Wrong password.";
  else if (code === "auth/invalid-email") msg = "Email format is invalid.";
  else if (code === "auth/email-already-in-use") msg = "Email already used. Please login.";
  else if (code === "auth/weak-password") msg = "Password too weak (min 6).";
  else if (code === "auth/network-request-failed") msg = "Network error. Check internet / VPN.";
  else if (code === "auth/too-many-requests") msg = "Too many tries. Wait and try again.";
  else if (code === "auth/operation-not-allowed")
    msg = "Email/Password sign-in is OFF in Firebase Console.";
  else if (code === "auth/unauthorized-domain")
    msg = "Domain not allowed. Use Live Server / add domain in Firebase Auth settings.";
  else msg = err?.message || "Auth failed.";

  return `Error: ${code}\n${msg}`;
}

export function initAuthUI() {
  const authTitle = document.getElementById("authTitle");
  const toggleBtn = document.getElementById("authToggleBtn");
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");

  const loginMsg = document.getElementById("loginMsg");
  const registerMsg = document.getElementById("registerMsg");

  toggleBtn?.addEventListener("click", () => {
    const loginVisible = !loginForm.classList.contains("hidden");
    loginForm.classList.toggle("hidden", loginVisible);
    registerForm.classList.toggle("hidden", !loginVisible);

    authTitle.textContent = loginVisible ? "Sign Up" : "Login";
    toggleBtn.textContent = loginVisible ? "Back to login" : "Create account";

    show(loginMsg, "", true);
    show(registerMsg, "", true);
  });

  registerForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    show(registerMsg, "Creating account...", true);

    const email = document.getElementById("registerEmail")?.value?.trim() || "";
    const pass = document.getElementById("registerPassword")?.value || "";

    try {
      await createUserWithEmailAndPassword(auth, email, pass);
      show(registerMsg, "✅ Account created & logged in.", true);
      registerForm.reset();
    } catch (err) {
      show(registerMsg, friendly(err));
    }
  });

  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    show(loginMsg, "Logging in...", true);

    const email = document.getElementById("loginEmail")?.value?.trim() || "";
    const pass = document.getElementById("loginPassword")?.value || "";

    try {
      await signInWithEmailAndPassword(auth, email, pass);
      show(loginMsg, "✅ Login success", true);
      loginForm.reset();
    } catch (err) {
      show(loginMsg, friendly(err));
    }
  });

  document.getElementById("btnLogout")?.addEventListener("click", () => logout());
}

export function logout() {
  return signOut(auth);
}