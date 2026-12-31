import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Replace these values with the configuration from Firebase Console.
const firebaseConfig = {
  apiKey: "AIzaSyBHdzPZUk-gL7s_O3ckrpMI03SjMMfJlPo",
  authDomain: "crimsonwav-updated.firebaseapp.com",
  projectId: "crimsonwav-updated",
  storageBucket: "crimsonwav-updated.firebasestorage.app",
  messagingSenderId: "48712280581",
  appId: "1:48712280581:web:e04c58164200fa7281ca6c",
  measurementId: "G-KFKW7L3F99"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
