import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyB66Tk__U9XQX1CB4MT_Zhe-NKJVZhJrkY",
  authDomain: "gen-lang-client-0334830829.firebaseapp.com",
  projectId: "gen-lang-client-0334830829",
  storageBucket: "gen-lang-client-0334830829.firebasestorage.app",
  messagingSenderId: "385152937649",
  appId: "1:385152937649:web:a7b3963dc396adfb5d7c90"
};

const app = initializeApp(firebaseConfig);

// Initialize Firestore with the custom database ID
export const db = getFirestore(app, "ai-studio-fa700a7d-db37-4da6-837e-59f33380356e");
