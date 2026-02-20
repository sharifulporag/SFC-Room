import { initializeApp } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js";

// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCEPUQgZgxhj0CzxaBGlaThjJWqW35ysYw",
  authDomain: "entry-and.firebaseapp.com",
  projectId: "entry-and",
  storageBucket: "entry-and.firebasestorage.app",
  messagingSenderId: "122233856963",
  appId: "1:122233856963:web:a529a0a00346557418d376",
  measurementId: "G-D14Z05TTNZ"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);