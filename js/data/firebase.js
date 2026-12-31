// Sign-in and cloud storage. The documents are the same ones the app writes:
// users/{uid}/data/{bucket} with a map `r` from record id to its JSON.
import {
  initializeApp, getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  updateProfile, sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup, signOut, reauthenticateWithPopup,
  reauthenticateWithCredential, EmailAuthProvider, deleteUser, getFirestore, collection, doc, getDocs,
  runTransaction, writeBatch, serverTimestamp, deleteField,
} from '../../vendor/firebase.js';
import { firebaseConfig } from '../config.js';

const MESSAGES = {
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong email or password.',
  'auth/user-not-found': 'Wrong email or password.',
  'auth/user-mismatch': 'That is a different account.',
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/invalid-email': 'That email address is not valid.',
  'auth/weak-password': 'Choose a stronger password.',
  'auth/network-request-failed': 'No internet connection.',
  'auth/too-many-requests': 'Too many attempts. Try again later.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/operation-not-allowed': 'This sign-in method is not turned on.',
  'auth/requires-recent-login': 'Please sign in again.',
  'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
  'auth/cancelled-popup-request': 'Google sign-in was cancelled.',
  'auth/popup-blocked': 'Allow pop-ups for this site, then try again.',
  'auth/unauthorized-domain': 'This web address is not yet allowed in Firebase.',
};

export class AuthFailure extends Error {}

async function guard(action) {
  try {
    return await action();
  } catch (e) {
    console.warn('Sign-in:', e);
    throw new AuthFailure(MESSAGES[e.code] ?? 'Something went wrong. Please try again.');
  }
}

export function createFirebase() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const user = (u) => u && ({
    uid: u.uid, email: u.email ?? '', name: u.displayName ?? '', photo: u.photoURL,
    hasPassword: u.providerData.some((p) => p.providerId === 'password'),
  });
  const data = (uid) => collection(db, 'users', uid, 'data');
  const records = (document) => new Map(Object.entries(document?.r ?? {}).filter(([, v]) => typeof v === 'string'));
  const timeout = (promise) => Promise.race([promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 20000))]);

  return {
    auth: {
      onChange: (listener) => onAuthStateChanged(auth, (u) => listener(user(u))),
      signIn: (email, password) => guard(() => signInWithEmailAndPassword(auth, email.trim(), password)),
      register: (name, email, password) => guard(async () => {
        const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(result.user, { displayName: name.trim() });
        return user(result.user);
      }),
      resetPassword: (email) => guard(() => sendPasswordResetEmail(auth, email.trim())),
      google: () => guard(() => signInWithPopup(auth, new GoogleAuthProvider())),
      signOut: () => guard(() => signOut(auth)),
      confirmIdentity: (password) => guard(() => (password === null
        ? reauthenticateWithPopup(auth.currentUser, new GoogleAuthProvider())
        : reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, password)))),
      deleteUser: () => guard(() => deleteUser(auth.currentUser)),
    },
    cloud: {
      async fetch(uid) {
        const result = await timeout(getDocs(data(uid)));
        const all = new Map();
        for (const d of result.docs) for (const [k, v] of records(d.data())) all.set(k, v);
        return all;
      },
      update(uid, bucket, build) {
        const ref = doc(data(uid), bucket);
        return timeout(runTransaction(db, async (t) => {
          const current = await t.get(ref);
          const changes = build(records(current.data()));
          if (!Object.keys(changes).length) return;
          const r = {};
          for (const [k, v] of Object.entries(changes)) r[k] = v === null ? deleteField() : v;
          t.set(ref, { r, updatedAt: serverTimestamp() }, { merge: true });
        }));
      },
      async deleteAll(uid) {
        const result = await timeout(getDocs(data(uid)));
        const batch = writeBatch(db);
        for (const d of result.docs) batch.delete(d.ref);
        await timeout(batch.commit());
      },
    },
  };
}
