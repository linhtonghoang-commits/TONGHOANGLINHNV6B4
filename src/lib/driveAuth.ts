import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;
export const TEACHER_EMAIL = 'linh.tonghoang@gmail.com';

export const app: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

const driveProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => driveProvider.addScope(scope));
driveProvider.setCustomParameters({ prompt: 'select_account' });

const basicProvider = new GoogleAuthProvider();
basicProvider.setCustomParameters({ prompt: 'select_account' });

let cachedAccessToken: string | null = null;

export const isTeacherUser = (user: User | null): boolean => {
  return Boolean(
    user?.email &&
      user.email.toLowerCase() === TEACHER_EMAIL.toLowerCase() &&
      user.emailVerified
  );
};

export const initAuth = (
  onUserChange: (user: User | null, driveToken: string | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user) {
      cachedAccessToken = null;
      onUserChange(null, null);
      return;
    }
    onUserChange(user, cachedAccessToken);
  });
};

export const googleSignIn = async (
  requestDriveAccess = true
): Promise<{ user: User; accessToken: string | null }> => {
  const provider = requestDriveAccess ? driveProvider : basicProvider;
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken && requestDriveAccess) {
    cachedAccessToken = credential.accessToken;
  }
  return { user: result.user, accessToken: cachedAccessToken };
};

export const connectGoogleDriveToken = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  const result = await signInWithPopup(auth, driveProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Không lấy được quyền truy cập Google Drive. Vui lòng thử lại.');
  }
  cachedAccessToken = credential.accessToken;
  return { user: result.user, accessToken: cachedAccessToken };
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const clearCachedToken = () => {
  cachedAccessToken = null;
};

export const logout = async () => {
  cachedAccessToken = null;
  await auth.signOut();
};

export function formatFirebaseAuthError(error: unknown): {
  code: string;
  message: string;
  suggestNewTab: boolean;
  unauthorizedDomainHost?: string;
} {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  if (code === 'auth/network-request-failed') {
    return {
      code,
      message:
        'Không thể kết nối khung xác thực Google (do mạng chậm, trình chặn quảng cáo hoặc trình duyệt hạn chế khung nhúng). Vui lòng thử bấm lại, tắt trình chặn quảng cáo hoặc mở ứng dụng ở tab mới để đăng nhập.',
      suggestNewTab: true,
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      code,
      message:
        'Trình duyệt đang chặn cửa sổ đăng nhập Google. Vui lòng cho phép pop-up hoặc mở ứng dụng ở tab mới.',
      suggestNewTab: true,
    };
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      message: 'Cửa sổ đăng nhập Google đã được đóng trước khi hoàn tất. Vui lòng thử lại.',
      suggestNewTab: false,
    };
  }
  if (code === 'auth/unauthorized-domain') {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    return {
      code,
      message: hostname
        ? `Tên miền "${hostname}" chưa được thêm vào danh sách tên miền cho phép đăng nhập Google (Authorized domains) trên Firebase.`
        : 'Tên miền hiện tại chưa được cấp quyền đăng nhập Google. Vui lòng thêm tên miền vào Firebase Authorized domains.',
      suggestNewTab: false,
      unauthorizedDomainHost: hostname || undefined,
    };
  }

  return {
    code,
    message:
      error instanceof Error && error.message
        ? error.message
        : 'Không thể đăng nhập Google. Vui lòng thử lại.',
    suggestNewTab: false,
  };
}

