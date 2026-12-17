import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './driveAuth';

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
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
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface ClassroomRun {
  id: string;
  ownerUid: string;
  name: string;
  className: string;
  score: number;
  correct: number;
  total: number;
  maxCombo: number;
  achievement: string;
  victory: boolean;
  timeText: string;
  syncedToDrive: boolean;
  playedAt: string;
}

export interface NewClassroomRunInput {
  name: string;
  className: string;
  score: number;
  correct: number;
  total: number;
  maxCombo: number;
  achievement: string;
  victory: boolean;
  timeText: string;
}

const STUDENT_RUNS_PATH = 'studentRuns';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `run_${Date.now()}`;
}

function clampString(raw: string, fallback: string, maxLen: number): string {
  const trimmed = (raw || '').trim().replace(/[\r\n\t]+/g, ' ');
  const value = trimmed.length > 0 ? trimmed : fallback;
  return value.slice(0, maxLen);
}

function clampInt(raw: number, min: number, max: number): number {
  const n = Math.round(Number(raw) || 0);
  return Math.max(min, Math.min(max, n));
}

export async function submitStudentRun(input: NewClassroomRunInput): Promise<string> {
  const rawUid = auth.currentUser?.emailVerified ? auth.currentUser.uid : null;
  const ownerUid = rawUid ? sanitizeId(rawUid) : 'student_guest';

  const runId = sanitizeId(`run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const cleanCorrect = clampInt(input.correct, 0, 24);
  const cleanTotal = clampInt(Math.max(cleanCorrect, input.total), cleanCorrect, 24);

  const payload = {
    ownerUid,
    name: clampString(input.name, 'Học sinh', 60),
    className: clampString(input.className, 'Chưa ghi lớp', 24),
    score: clampInt(input.score, 0, 100000),
    correct: cleanCorrect,
    total: cleanTotal,
    maxCombo: clampInt(input.maxCombo, 0, 24),
    achievement: clampString(input.achievement, 'Hoàn thành lượt đua', 80),
    victory: Boolean(input.victory),
    timeText: clampString(input.timeText, '00:00', 16),
    syncedToDrive: false,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, STUDENT_RUNS_PATH, runId), payload);
    return runId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${STUDENT_RUNS_PATH}/${runId}`);
  }
}

export function subscribeClassroomRuns(
  isTeacher: boolean,
  uid: string,
  onData: (runs: ClassroomRun[]) => void,
  onError: (message: string) => void
): Unsubscribe {
  const q = isTeacher
    ? query(collection(db, STUDENT_RUNS_PATH), orderBy('createdAt', 'desc'), limit(200))
    : query(
        collection(db, STUDENT_RUNS_PATH),
        where('ownerUid', '==', uid),
        limit(100)
      );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ClassroomRun[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const created = d.createdAt instanceof Timestamp ? d.createdAt.toDate() : null;
        return {
          id: docSnap.id,
          ownerUid: String(d.ownerUid || ''),
          name: String(d.name || 'Học sinh'),
          className: String(d.className || 'Chưa ghi lớp'),
          score: Number(d.score || 0),
          correct: Number(d.correct || 0),
          total: Number(d.total || 0),
          maxCombo: Number(d.maxCombo || 0),
          achievement: String(d.achievement || 'Hoàn thành lượt đua'),
          victory: Boolean(d.victory),
          timeText: String(d.timeText || '00:00'),
          syncedToDrive: Boolean(d.syncedToDrive),
          playedAt: created ? created.toISOString() : '',
        };
      });
      items.sort((a, b) => b.playedAt.localeCompare(a.playedAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, STUDENT_RUNS_PATH);
      } catch (wrapped) {
        onError(
          wrapped instanceof Error ? wrapped.message : 'Không thể tải danh sách điểm lớp học.'
        );
      }
    }
  );
}

export async function markRunsSyncedToDrive(runIds: string[]): Promise<void> {
  if (runIds.length === 0) return;
  try {
    const chunkSize = 400;
    for (let i = 0; i < runIds.length; i += chunkSize) {
      const batch = writeBatch(db);
      runIds.slice(i, i + chunkSize).forEach((id) => {
        batch.update(doc(db, STUDENT_RUNS_PATH, id), { syncedToDrive: true });
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, STUDENT_RUNS_PATH);
  }
}

export async function markSingleRunSynced(runId: string): Promise<void> {
  try {
    await updateDoc(doc(db, STUDENT_RUNS_PATH, runId), { syncedToDrive: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${STUDENT_RUNS_PATH}/${runId}`);
  }
}

export async function deleteClassroomRun(runId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, STUDENT_RUNS_PATH, runId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${STUDENT_RUNS_PATH}/${runId}`);
  }
}
