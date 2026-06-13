import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyBUPV67tgT6Cz-wI4YefTd3okFgiu2SGGY",
  authDomain: "poker-princes.firebaseapp.com",
  projectId: "poker-princes",
  storageBucket: "poker-princes.firebasestorage.app",
  messagingSenderId: "902052923919",
  appId: "1:902052923919:web:4007a275531bb8b687f17a"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
