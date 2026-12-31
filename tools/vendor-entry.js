export { initializeApp } from 'firebase/app';
export {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile,
  sendPasswordResetEmail, GoogleAuthProvider, signInWithPopup, signOut, reauthenticateWithPopup,
  reauthenticateWithCredential, EmailAuthProvider, deleteUser,
} from 'firebase/auth';
export {
  getFirestore, collection, doc, getDocs, runTransaction, writeBatch, serverTimestamp, deleteField,
} from 'firebase/firestore/lite';
