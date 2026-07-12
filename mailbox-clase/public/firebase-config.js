import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAtxPK5gVRE-jozPi0sK31OJ9VZFeFRTzI",
  authDomain: "mailbox-45-4.firebaseapp.com",
  projectId: "mailbox-45-4",
  storageBucket: "mailbox-45-4.firebasestorage.app",
  messagingSenderId: "471555053076",
  appId: "1:471555053076:web:a6cf493bd6520a7d41b901",
  measurementId: "G-6YR0QWB0GD"
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
