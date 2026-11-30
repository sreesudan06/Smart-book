// Public Firebase web config (safe to ship to the browser).
// Env vars override the built-in project defaults.
// This is the single place the Firebase project is chosen: the Firestore REST
// helper and firebase-admin both read projectId from here.
export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyCJkDzEDU9aj7IUh_o1WBGhDPtZvPzJieg',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'farescale-bcf94.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'farescale-bcf94',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'farescale-bcf94.firebasestorage.app',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '10240023456',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:10240023456:web:368a55e2af03de977062c5',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-XC3PBLZJ95',
};
