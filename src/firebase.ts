import { initializeApp } from 'firebase/app';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth, GoogleAuthProvider, connectAuthEmulator, setPersistence, browserSessionPersistence } from 'firebase/auth';

// Modo de teste: `npm run teste:site` usa o Firebase local (emuladores), nunca o banco real.
export const EMULADOR = import.meta.env.VITE_USE_EMULATOR === 'true';

const firebaseConfig = EMULADOR
  ? { apiKey: 'demo-key', authDomain: 'localhost', projectId: 'demo-futnews' }
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    };

const app = initializeApp(firebaseConfig);
const db = initializeFirestore(app, {
  // no teste cada aba é um técnico diferente: cache só em memória
  localCache: EMULADOR
    ? memoryLocalCache()
    : persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

if (EMULADOR) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  // cada aba pode ser um técnico diferente
  setPersistence(auth, browserSessionPersistence);
}

export { db, auth, provider };
