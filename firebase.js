import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  arrayUnion,
  doc,
  getFirestore,
  onSnapshot,
  runTransaction,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

import { APP_CONFIG, firebaseConfig } from "./config.js";

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);

export function roomRef(code) {
  return doc(db, APP_CONFIG.collection, APP_CONFIG.prefix + code);
}

export { arrayUnion, db, onSnapshot, runTransaction, updateDoc };
