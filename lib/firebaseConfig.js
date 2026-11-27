// Public Firebase web config (safe to ship to the browser).
// Env vars override the built-in project defaults.
export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBDLETQKFec0XJ8ZWT01JP5ITff08T0yZI',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'farexo-3ac88.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'farexo-3ac88',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'farexo-3ac88.firebasestorage.app',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '714176775228',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:714176775228:web:e14819b6516419f20b2f39',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-3R342SZLP9',
};
