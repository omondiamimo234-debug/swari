import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Single unified Firebase project from firebase-applet-config.json
// (Auth and Firestore share the exact same project so request.auth always matches rules.)
const primaryApp = initializeApp(firebaseConfig);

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

export const authApp = primaryApp;
export const db = createFirestoreDb(primaryApp, firebaseConfig.firestoreDatabaseId);
// Kept as an alias to the single authoritative Firestore database for backwards compatibility.
export const dataDb = db;

export const auth = getAuth(primaryApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_PROJECTS = {
  authProjectId: firebaseConfig.projectId,
  authDatabaseId: firebaseConfig.firestoreDatabaseId,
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

export function isFirestoreQuotaError(error: unknown): boolean {
  const code = String((error as { code?: string })?.code || '').toLowerCase();
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return (
    code === 'resource-exhausted' ||
    code.endsWith('/resource-exhausted') ||
    msg.includes('quota exceeded') ||
    msg.includes('too many requests')
  );
}

export function isDegradableFirestoreError(error: unknown): boolean {
  return (
    isPermissionDeniedError(error) ||
    isFirestoreOfflineError(error) ||
    isFirestoreQuotaError(error)
  );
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
