import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Existing swaribet project handles all Sign-In / Sign-Up (and authenticated Firestore
// rules require db and auth to share the same Firebase project so request.auth is valid).
const AUTH_FIREBASE_CONFIG = {
  projectId: 'swaribet',
  appId: '1:628983004230:web:5a6af58d454404eeb19e47',
  apiKey: 'AIzaSyBhOXenoboPgr6TlEAadTVDh_uAdeI_AVA',
  authDomain: 'swaribet.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-swaribet-58365b92-b48a-4b2a-b5fd-24f12cf8c6fd',
  storageBucket: 'swaribet.firebasestorage.app',
  messagingSenderId: '628983004230',
  measurementId: '',
  oAuthClientId: '628983004230-cd6kqi4hipk9u1qvr8latgbfb0uvp581.apps.googleusercontent.com',
  recaptchaSiteKey: '',
};

export const authApp = initializeApp(AUTH_FIREBASE_CONFIG, 'swaribet-auth');
const dataApp = initializeApp(firebaseConfig);

function createFirestoreDb(targetApp: FirebaseApp, databaseId?: string) {
  const dbId = databaseId && databaseId !== '(default)' ? databaseId : undefined;
  try {
    return dbId
      ? initializeFirestore(targetApp, { experimentalForceLongPolling: true }, dbId)
      : initializeFirestore(targetApp, { experimentalForceLongPolling: true });
  } catch {
    return dbId ? getFirestore(targetApp, dbId) : getFirestore(targetApp);
  }
}

// Authenticated Firestore DB (same project as `auth` so request.auth works in rules)
export const db = createFirestoreDb(authApp, AUTH_FIREBASE_CONFIG.firestoreDatabaseId);
// New project Firestore DB (from firebase-applet-config.json) for public data & dual-DB setup
export const dataDb = createFirestoreDb(dataApp, firebaseConfig.firestoreDatabaseId);

export const auth = getAuth(authApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_PROJECTS = {
  authProjectId: AUTH_FIREBASE_CONFIG.projectId,
  authDatabaseId: AUTH_FIREBASE_CONFIG.firestoreDatabaseId,
  dataProjectId: firebaseConfig.projectId,
  dataDatabaseId: firebaseConfig.firestoreDatabaseId,
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function isPermissionDeniedError(error: unknown): boolean {
  const code = String((error as { code?: string })?.code || '');
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    code === 'permission-denied' ||
    code.endsWith('/permission-denied') ||
    msg.includes('Missing or insufficient permissions')
  );
}

export function isFirestoreOfflineError(error: unknown): boolean {
  const code = String((error as { code?: string })?.code || '').toLowerCase();
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    code === 'unavailable' ||
    code.endsWith('/unavailable') ||
    code === 'deadline-exceeded' ||
    code === 'failed-precondition' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore backend') ||
    msg.includes('network error') ||
    msg.includes('failed to fetch')
  );
}

export function isDegradableFirestoreError(error: unknown): boolean {
  return isPermissionDeniedError(error) || isFirestoreOfflineError(error);
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      console.warn('Firestore backend unreachable on boot; using local/server fallback.');
    }
  }
}

void testConnection();
