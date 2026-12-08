import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
];

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  if (scope !== 'openid' && scope !== 'email' && scope !== 'profile') {
    provider.addScope(scope);
  }
}
provider.setCustomParameters({ prompt: 'consent' });

// In-memory token cache only (never persisted to localStorage or sessionStorage)
let cachedGoogleAccessToken: string | null = null;
let cachedFirebaseIdToken: string | null = null;
let workspaceSessionId: string =
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? `ws_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
    : `ws_${Math.random().toString(36).slice(2, 18)}`;

export interface AuthSessionState {
  firebaseUser: User | null;
  googleAccessToken: string | null;
  firebaseIdToken: string | null;
  workspaceSessionId: string;
}

export function initFirebaseAuthListener(
  onUpdate: (state: AuthSessionState) => void
): () => void {
  return onAuthStateChanged(auth, async (user) => {
    if (user) {
      try {
        cachedFirebaseIdToken = await user.getIdToken();
      } catch {
        cachedFirebaseIdToken = null;
      }
      onUpdate({
        firebaseUser: user,
        googleAccessToken: cachedGoogleAccessToken,
        firebaseIdToken: cachedFirebaseIdToken,
        workspaceSessionId,
      });
    } else {
      cachedGoogleAccessToken = null;
      cachedFirebaseIdToken = null;
      onUpdate({
        firebaseUser: null,
        googleAccessToken: null,
        firebaseIdToken: null,
        workspaceSessionId,
      });
    }
  });
}

export async function signInWithGoogleWorkspace(): Promise<AuthSessionState> {
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedGoogleAccessToken = credential?.accessToken ?? null;
  cachedFirebaseIdToken = await result.user.getIdToken();

  return {
    firebaseUser: result.user,
    googleAccessToken: cachedGoogleAccessToken,
    firebaseIdToken: cachedFirebaseIdToken,
    workspaceSessionId,
  };
}

export async function signOutGoogleWorkspace(): Promise<AuthSessionState> {
  await signOut(auth);
  cachedGoogleAccessToken = null;
  cachedFirebaseIdToken = null;
  return {
    firebaseUser: null,
    googleAccessToken: null,
    firebaseIdToken: null,
    workspaceSessionId,
  };
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-Workspace-Session': workspaceSessionId,
  };
  if (auth.currentUser) {
    try {
      cachedFirebaseIdToken = await auth.currentUser.getIdToken();
    } catch {
      // keep existing token if refresh temporarily fails
    }
  }
  if (cachedFirebaseIdToken) {
    headers['Authorization'] = `Bearer ${cachedFirebaseIdToken}`;
  }
  if (cachedGoogleAccessToken) {
    headers['X-Google-Access-Token'] = cachedGoogleAccessToken;
  }
  return headers;
}

export function hasLiveGoogleWorkspaceToken(): boolean {
  return Boolean(cachedGoogleAccessToken);
}
