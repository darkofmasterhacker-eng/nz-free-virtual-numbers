// Firebase Configuration - NZ Virtual Numbers
// Client-side only. Never put IVASMS API keys here.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.0/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/10.14.0/firebase-auth.js";
import { getDatabase, ref, set, get, push, onValue, update, query, orderByChild, equalTo, limitToLast } from "https://www.gstatic.com/firebasejs/10.14.0/firebase-database.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.14.0/firebase-analytics.js";

const firebaseConfig = {
  apiKey: "AIzaSyBNDAkiixAUyOi_AEScb9NKSJ7TiFqc5TA",
  authDomain: "nz-virtual-numbers.firebaseapp.com",
  databaseURL: "https://nz-virtual-numbers-default-rtdb.firebaseio.com",
  projectId: "nz-virtual-numbers",
  storageBucket: "nz-virtual-numbers.firebasestorage.app",
  messagingSenderId: "392034218025",
  appId: "1:392034218025:web:4b9caf8ed4d737c32aec38",
  measurementId: "G-ZH8QRZM45Q"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
let analytics = null;
try {
  analytics = getAnalytics(app);
} catch (e) {
  // analytics optional in some environments
}

export {
  app,
  auth,
  db,
  analytics,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  ref,
  set,
  get,
  push,
  onValue,
  update,
  query,
  orderByChild,
  equalTo,
  limitToLast
};
