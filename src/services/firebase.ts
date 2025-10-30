import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';

// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyA2h5xRY5-gJR3Y8W8364-ablZOy3jqK14",
  authDomain: "billreader-aadhvikak.firebaseapp.com",
  projectId: "billreader-aadhvikak",
  storageBucket: "billreader-aadhvikak.firebasestorage.app",
  messagingSenderId: "420814427761",
  appId: "1:420814427761:web:34cb7627809f3d4bbcedd0",
  measurementId: "G-D5NPYNQF6G"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app);

const USE_MOCK_AUTH = true;

let authImpl: any = null;
if (USE_MOCK_AUTH) {
  authImpl = {
    currentUser: { uid: 'mock-uid-123' },
  };
  console.log('Firebase: using MOCK auth (USE_MOCK_AUTH=true)');
} else {
  try {
    const rnAuthModuleName = 'firebase' + '/auth/react-native';
    const asyncStorageModuleName = '@react-native-async-storage' + '/async-storage';
    const { initializeAuth, getReactNativePersistence } = require(rnAuthModuleName);
    const AsyncStorage = require(asyncStorageModuleName).default;
    authImpl = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch (e) {
    console.warn('React Native auth/native storage not available, falling back to web getAuth', e);
    const { getAuth } = require('firebase/auth');
    authImpl = getAuth(app);
  }
}
export const auth = authImpl;

export async function ensureSignedIn(): Promise<string | null> {
  try {
    if (USE_MOCK_AUTH) {
      return auth.currentUser?.uid ?? null;
    }

    if (!auth.currentUser) {
      await signInAnonymously(auth);
      console.log('Firebase: signed in anonymously');
    }
    return auth.currentUser?.uid ?? null;
  } catch (e) {
    console.error('Firebase: anonymous sign-in failed', e);
    return null;
  }
}

export default app;