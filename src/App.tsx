import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { CloudUpload, FolderCheck, Gamepad2, LogOut, Send, Table2 } from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DriveRecordsView } from './components/DriveRecordsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  deleteClassroomRun,
  markRunsSyncedToDrive,
  markSingleRunSynced,
  submitStudentRun,
  subscribeClassroomRuns,
  type ClassroomRun,
  type NewClassroomRunInput,
} from './lib/classroomStore';
import {
  TEACHER_EMAIL,
  clearCachedToken,
  connectGoogleDriveToken,
  formatFirebaseAuthError,
  getAccessToken,
  googleSignIn,
  initAuth,
  isTeacherUser,
  logout,
} from './lib/driveAuth';
import {
  DRIVE_FILE_NAME,
  DRIVE_FOLDER_NAME,
  DriveUnauthorizedError,
  deleteDriveFile,
  fetchDriveRecords,
  saveAllRecordsToDrive,
  type DriveFileMeta,
  type StudentRecord,
} from './lib/googleDriveRecords';
import firebaseConfig from '../firebase-applet-config.json';

const GAME_URL = '/assets/aistudio/ua_i_u_v_t_ch_ng_ng_i_v_t_7c637f39.html';

interface RacePayload {
  name?: string;
  className?: string;
  score?: number;
  correct?: number;
  total?: number;
  maxCombo?: number;
  victory?: boolean;
  timeText?: string;
  achievement?: string;
}

type PendingAction =
  | {
      kind: 'submitRun';
      input: NewClassroomRunInput;
    }
  | {
      kind: 'syncAllToDrive';
      runs: ClassroomRun[];
    }
  | {
      kind: 'deleteRun';
      run: ClassroomRun;
    }
  | {
      kind: 'deleteDriveFile';
      file: DriveFileMeta;
    };

function AppContent() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authSuggestNewTab, setAuthSuggestNewTab] = useState(false);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);

  // Mặc định mở thẳng trò chơi để học sinh vào chơi ngay không cần đăng nhập Google
  const [activeTab, setActiveTab] = useState<'game' | 'records'>('game');
  const [firestoreRuns, setFirestoreRuns] = useState<ClassroomRun[]>([]);
  const [isLoadingRuns, setIsLoadingRuns] = useState(false);
  const [driveFile, setDriveFile] = useState<DriveFileMeta | null>(null);
  const [driveFolder, setDriveFolder] = useState<DriveFileMeta | null>(null);
  const [isLoadingDrive, setIsLoadingDrive] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [latestUnsavedRace, setLatestUnsavedRace] = useState<NewClassroomRunInput | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const isTeacher = isTeacherUser(user);

  const focusGame = () => {
    iframeRef.current?.focus();
    iframeRef.current?.contentWindow?.focus();
  };

  const handleDriveUnauthorized = useCallback(() => {
    clearCachedToken();
    setDriveToken(null);
    setPendingAction(null);
    setDriveError(
      'Phiên quyền Google Drive đã hết hạn. Vui lòng nhấn "Kết nối Google Drive của tôi" để tiếp tục đồng bộ.'
    );
  }, []);

  const loadTeacherData = useCallback(
    async (signedInUser: User, overrideDriveToken?: string) => {
      if (!isTeacherUser(signedInUser)) return;
      setIsLoadingDrive(true);
      setDriveError(null);
      try {
        const activeDriveToken =
          overrideDriveToken ?? (await getAccessToken()) ?? driveToken;
        if (activeDriveToken) {
          const result = await fetchDriveRecords(activeDriveToken);
          setDriveFolder(result.folder);
          setDriveFile(result.file);
        }
      } catch (err) {
        if (err instanceof DriveUnauthorizedError) {
          handleDriveUnauthorized();
          return;
        }
        setDriveError(
          err instanceof Error ? err.message : 'Không thể tải tệp Google Drive.'
        );
      } finally {
        setIsLoadingDrive(false);
      }
    },
    [driveToken, handleDriveUnauthorized]
  );

  useEffect(() => {
    const unsubscribe = initAuth((signedInUser, tokenInMem) => {
      setUser(signedInUser);
      setDriveToken(tokenInMem);
      setIsCheckingAuth(false);
      if (!signedInUser) {
        setFirestoreRuns([]);
        setDriveFile(null);
        setDriveFolder(null);
        return;
      }
      if (isTeacherUser(signedInUser)) {
        void loadTeacherData(signedInUser, tokenInMem ?? undefined);
      }
    });
    return unsubscribe;
  }, [loadTeacherData]);

  useEffect(() => {
    if (!user?.uid || !isTeacherUser(user)) {
      setFirestoreRuns([]);
      return;
    }
    setIsLoadingRuns(true);
    const unsubscribe = subscribeClassroomRuns(
      true,
      user.uid,
      (runs) => {
        setFirestoreRuns(runs);
        setIsLoadingRuns(false);
      },
      (errMessage) => {
        setDriveError(errMessage);
        setIsLoadingRuns(false);
      }
    );
    return unsubscribe;
  }, [user]);

  const handleTeacherLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    setAuthSuggestNewTab(false);
    setUnauthorizedHost(null);
    try {
      const result = await googleSignIn(true);
      setUser(result.user);
      setDriveToken(result.accessToken);
      if (isTeacherUser(result.user)) {
        await loadTeacherData(result.user, result.accessToken ?? undefined);
      }
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setAuthNotice(formatted.message);
      setAuthSuggestNewTab(formatted.suggestNewTab);
      setUnauthorizedHost(formatted.unauthorizedDomainHost ?? null);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleConnectTeacherDrive = async () => {
    setDriveError(null);
    try {
      const result = await connectGoogleDriveToken();
      setUser(result.user);
      setDriveToken(result.accessToken);
      if (isTeacherUser(result.user)) {
        await loadTeacherData(result.user, result.accessToken);
        setStatusBanner('Đã kết nối Google Drive của Giáo viên thành công!');
      } else {
        setDriveError(
          `Tài khoản hiện tại (${result.user.email}) không phải tài khoản Giáo viên (${TEACHER_EMAIL}).`
        );
      }
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setDriveError(formatted.message);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setDriveToken(null);
    setFirestoreRuns([]);
    setDriveFile(null);
    setDriveFolder(null);
    setPendingAction(null);
  };

  const buildInputFromPayload = (payload: RacePayload): NewClassroomRunInput => ({
    name: (payload.name || '').trim() || 'Học sinh',
    className: (payload.className || '').trim() || 'Chưa ghi lớp',
    score: Math.max(0, Math.round(Number(payload.score) || 0)),
    correct: Math.max(0, Math.min(24, Math.round(Number(payload.correct) || 0))),
    total: Math.max(0, Math.min(24, Math.round(Number(payload.total) || 0))),
    maxCombo: Math.max(0, Math.min(24, Math.round(Number(payload.maxCombo) || 0))),
    achievement: (payload.achievement || '').trim() || 'Hoàn thành lượt đua',
    victory: Boolean(payload.victory),
    timeText: (payload.timeText || '00:00').trim(),
  });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; payload?: RacePayload } | null;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'OST_RACE_RESULT' && data.payload) {
        const input = buildInputFromPayload(data.payload);
        setLatestUnsavedRace(input);
        setPendingAction({ kind: 'submitRun', input });
      } else if (data.type === 'OST_OPEN_DRIVE_SAVE') {
        if (data.payload) {
          const input = buildInputFromPayload(data.payload);
          setLatestUnsavedRace(input);
          setPendingAction({ kind: 'submitRun', input });
        } else if (latestUnsavedRace) {
          setPendingAction({ kind: 'submitRun', input: latestUnsavedRace });
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [latestUnsavedRace]);

  const toDriveRecords = (runs: ClassroomRun[]): StudentRecord[] =>
    runs.map((r) => ({
      id: r.id,
      name: r.name,
      className: r.className,
      score: r.score,
      correct: r.correct,
      total: r.total,
      maxCombo: r.maxCombo,
      achievement: r.achievement,
      victory: r.victory,
      timeText: r.timeText,
      playedAt: r.playedAt,
    }));

  const executeConfirmedAction = async () => {
    if (!pendingAction) return;
    setIsMutating(true);
    setDriveError(null);

    try {
      if (pendingAction.kind === 'submitRun') {
        const newRunId = await submitStudentRun(pendingAction.input);
        setLatestUnsavedRace(null);

        if (isTeacher && user) {
          const activeToken = (await getAccessToken()) ?? driveToken;
          if (activeToken) {
            try {
              const latestDrive = await fetchDriveRecords(activeToken);
              const newDriveRec: StudentRecord = {
                id: newRunId,
                ...pendingAction.input,
                playedAt: new Date().toISOString(),
              };
              const merged = [
                newDriveRec,
                ...latestDrive.records.filter((r) => r.id !== newRunId),
              ];
              const saved = await saveAllRecordsToDrive(
                activeToken,
                merged,
                latestDrive.folder,
                latestDrive.file
              );
              setDriveFolder(saved.folder);
              setDriveFile(saved.file);
              await markSingleRunSynced(newRunId);
              setStatusBanner(
                `Đã lưu ${pendingAction.input.name} (${pendingAction.input.className}) vào hồ sơ lớp & Google Drive của bạn.`
              );
            } catch (err) {
              if (err instanceof DriveUnauthorizedError) {
                handleDriveUnauthorized();
              } else {
                setStatusBanner(
                  `Đã lưu ${pendingAction.input.name} vào hồ sơ lớp. Nhấn "Lưu vào Drive của tôi" để đồng bộ Drive.`
                );
              }
            }
          } else {
            setStatusBanner(
              `Đã thêm ${pendingAction.input.name} (${pendingAction.input.className}) vào hồ sơ lớp.`
            );
          }
        } else {
          // Học sinh nộp trực tiếp lên Cloud Firestore, KHÔNG cần đăng nhập Google
          setStatusBanner(
            `Đã nộp kết quả của ${pendingAction.input.name} (${pendingAction.input.className}) - ${pendingAction.input.score}đ cho Giáo viên!`
          );
        }
      } else if (pendingAction.kind === 'syncAllToDrive') {
        if (!user || !isTeacher) return;
        const activeToken = (await getAccessToken()) ?? driveToken;
        if (!activeToken) {
          setPendingAction(null);
          await handleConnectTeacherDrive();
          return;
        }
        const latestDrive = await fetchDriveRecords(activeToken);
        const byId = new Map<string, StudentRecord>();
        latestDrive.records.forEach((r) => byId.set(r.id, r));
        toDriveRecords(pendingAction.runs).forEach((r) => byId.set(r.id, r));
        const merged = Array.from(byId.values()).sort((a, b) =>
          b.playedAt.localeCompare(a.playedAt)
        );
        const saved = await saveAllRecordsToDrive(
          activeToken,
          merged,
          latestDrive.folder,
          latestDrive.file
        );
        setDriveFolder(saved.folder);
        setDriveFile(saved.file);

        const firestoreIdsToMark = firestoreRuns
          .filter((r) => !r.syncedToDrive)
          .map((r) => r.id);
        if (firestoreIdsToMark.length > 0) {
          await markRunsSyncedToDrive(firestoreIdsToMark);
        }

        setStatusBanner(
          `Đã lưu ${merged.length} hồ sơ học sinh vào tệp "${DRIVE_FILE_NAME}" trên Google Drive của bạn (${TEACHER_EMAIL})!`
        );
      } else if (pendingAction.kind === 'deleteRun') {
        if (!user || !isTeacher) return;
        const target = pendingAction.run;
        await deleteClassroomRun(target.id);
        setStatusBanner(
          `Đã xóa kết quả của ${target.name} (${target.className}) khỏi danh sách lớp.`
        );
      } else if (pendingAction.kind === 'deleteDriveFile') {
        const activeToken = (await getAccessToken()) ?? driveToken;
        if (!activeToken) {
          handleDriveUnauthorized();
          return;
        }
        await deleteDriveFile(activeToken, pendingAction.file.id);
        setDriveFile(null);
        setStatusBanner(`Đã xóa tệp ${pendingAction.file.name} trên Google Drive.`);
      }
      setPendingAction(null);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        handleDriveUnauthorized();
        return;
      }
      setDriveError(err instanceof Error ? err.message : 'Thao tác thất bại.');
      setPendingAction(null);
    } finally {
      setIsMutating(false);
    }
  };

  useEffect(() => {
    if (!statusBanner) return;
    const timer = window.setTimeout(() => setStatusBanner(null), 5500);
    return () => window.clearTimeout(timer);
  }, [statusBanner]);

  const unsyncedCount = firestoreRuns.filter((r) => !r.syncedToDrive).length;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-900">
      {/* Slim Workspace Header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-amber-300 bg-gradient-to-r from-amber-50 via-white to-sky-50 px-3 sm:px-4">
        <div className="flex items-center gap-2">
          <span className="hidden text-sm font-extrabold text-amber-950 sm:inline">
            🦤 Đua Đà Điểu • Ngữ văn 6
          </span>
          <div className="flex items-center rounded-xl border border-amber-200 bg-amber-100/70 p-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('game')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                activeTab === 'game'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-amber-900 hover:bg-amber-200/60'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              Chơi Đua Đà Điểu
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('records')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold transition-colors ${
                activeTab === 'records'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-amber-200/60'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              {isTeacher
                ? `Giáo viên & Drive (${firestoreRuns.length})`
                : 'Giáo viên & Drive'}
            </button>
          </div>
        </div>

        <div className="hidden min-w-0 flex-1 items-center justify-center px-2 md:flex">
          <span className="truncate text-sm font-extrabold tracking-wide text-amber-950 lg:text-base">
            🏫 Trường TH&amp;THCS Nguyễn Du
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isTeacher && unsyncedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                if (!driveToken) {
                  void handleConnectTeacherDrive();
                } else {
                  setPendingAction({
                    kind: 'syncAllToDrive',
                    runs: firestoreRuns,
                  });
                }
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                Lưu {unsyncedCount} bài mới vào Drive của tôi
              </span>
              <span className="md:hidden">Lưu Drive ({unsyncedCount})</span>
            </button>
          )}

          {latestUnsavedRace && (
            <button
              type="button"
              onClick={() =>
                setPendingAction({ kind: 'submitRun', input: latestUnsavedRace })
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-extrabold text-white shadow-xs hover:bg-sky-700"
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Nộp kết quả vừa chơi</span>
              <span className="md:hidden">Nộp bài</span>
            </button>
          )}

          {user ? (
            <>
              <span className="hidden items-center gap-1 rounded-lg bg-emerald-100 px-2 py-1 text-[11px] font-bold text-emerald-800 lg:inline-flex">
                <FolderCheck className="h-3.5 w-3.5" />
                {isTeacher ? `GV: ${user.email}` : user.email}
              </span>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
                title="Đăng xuất"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </>
          ) : (
            <span className="hidden rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900 sm:inline">
              🎓 Học sinh chơi ngay • Không cần đăng nhập
            </span>
          )}
        </div>
      </header>

      {/* Toast Status Banner */}
      {statusBanner && (
        <div className="border-b border-emerald-200 bg-emerald-600 px-4 py-1.5 text-center text-xs font-extrabold text-white">
          ✅ {statusBanner}
        </div>
      )}

      {/* Main Content */}
      <div className="relative min-h-0 flex-1">
        <div className={activeTab === 'game' ? 'h-full w-full' : 'hidden'}>
          <iframe
            ref={iframeRef}
            src={GAME_URL}
            title="Đua Đà Điểu Vượt Chướng Ngại Vật - Ngữ văn 6 Bài 4"
            onLoad={focusGame}
            className="block h-full w-full border-0"
            allow="autoplay"
          />
        </div>

        {activeTab === 'records' && (
          <>
            {isCheckingAuth ? (
              <div className="flex h-full items-center justify-center bg-amber-50 p-4">
                <div className="rounded-3xl border-4 border-amber-300 bg-white px-8 py-6 text-center shadow-lg">
                  <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-amber-200 border-t-orange-500" />
                  <p className="text-sm font-extrabold text-amber-900">
                    Đang kiểm tra đăng nhập Giáo viên...
                  </p>
                </div>
              </div>
            ) : !user ? (
              <div className="flex h-full items-center justify-center overflow-y-auto bg-gradient-to-b from-amber-50 to-sky-100 p-4">
                <div className="w-full max-w-md rounded-3xl border-4 border-amber-400 bg-white p-6 text-center shadow-2xl">
                  <div className="mx-auto mb-3 inline-flex rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold text-sky-800">
                    KHU VỰC DÀNH RIÊNG CHO GIÁO VIÊN
                  </div>
                  <h2 className="text-xl font-extrabold text-amber-950 sm:text-2xl">
                    👩‍🏫 Đăng nhập để lưu vào Google Drive của bạn
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    Học sinh chơi và nộp bài không cần đăng nhập. Riêng Giáo viên (
                    <span className="font-bold text-sky-700">{TEACHER_EMAIL}</span>) cần đăng
                    nhập Google để xem toàn bộ điểm cả lớp và đồng bộ thành tệp trên{' '}
                    <span className="font-bold text-slate-900">Google Drive của mình</span>.
                  </p>

                  {authNotice && (
                    <div className="my-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-700">
                      <p>{authNotice}</p>
                      {unauthorizedHost && (
                        <div className="mt-2 space-y-1.5 rounded-lg border border-rose-200 bg-white p-2 text-left text-[11px] font-semibold text-slate-700">
                          <p>
                            Vào Firebase Console → Authentication → Settings →{' '}
                            <span className="font-bold">Authorized domains</span>, nhấn{' '}
                            <span className="font-bold">Add domain</span> và thêm:{' '}
                            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-bold text-amber-950">
                              {unauthorizedHost}
                            </code>
                          </p>
                          <a
                            href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-sky-700"
                          >
                            ↗ Mở cài đặt Authorized domains trên Firebase
                          </a>
                        </div>
                      )}
                      {authSuggestNewTab && (
                        <a
                          href={typeof window !== 'undefined' ? window.location.href : '/'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-block rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-rose-700"
                        >
                          ↗ Mở ứng dụng ở tab mới để đăng nhập
                        </a>
                      )}
                    </div>
                  )}

                  <div className="mt-5 flex flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleTeacherLogin()}
                      disabled={isLoggingIn}
                      className="gsi-material-button"
                    >
                      <div className="gsi-material-button-state" />
                      <div className="gsi-material-button-content-wrapper">
                        <div className="gsi-material-button-icon">
                          <svg
                            version="1.1"
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 48 48"
                            style={{ display: 'block' }}
                          >
                            <path
                              fill="#EA4335"
                              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                            />
                            <path
                              fill="#4285F4"
                              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                            />
                            <path
                              fill="#34A853"
                              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                            />
                            <path fill="none" d="M0 0h48v48H0z" />
                          </svg>
                        </div>
                        <span className="gsi-material-button-contents">
                          {isLoggingIn ? 'Đang đăng nhập...' : 'Sign in with Google'}
                        </span>
                        <span style={{ display: 'none' }}>Sign in with Google</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('game')}
                      className="cursor-pointer text-xs font-bold text-slate-600 hover:underline"
                    >
                      ← Quay lại trò chơi cho học sinh
                    </button>
                  </div>
                </div>
              </div>
            ) : !isTeacher ? (
              <div className="flex h-full items-center justify-center bg-gradient-to-b from-amber-50 to-sky-100 p-4">
                <div className="w-full max-w-md rounded-3xl border-4 border-rose-300 bg-white p-6 text-center shadow-xl">
                  <div className="mb-2 text-3xl">🔒</div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Khu vực dành riêng cho Giáo viên
                  </h2>
                  <p className="mt-2 text-sm text-slate-600">
                    Bạn đang đăng nhập bằng tài khoản{' '}
                    <span className="font-bold text-slate-800">{user.email}</span>. Chỉ tài
                    khoản Giáo viên (<span className="font-bold text-sky-700">{TEACHER_EMAIL}</span>)
                    mới được xem danh sách điểm cả lớp và đồng bộ vào Google Drive của Giáo viên.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('game')}
                      className="cursor-pointer rounded-xl bg-amber-500 px-4 py-2 text-sm font-extrabold text-white hover:bg-amber-600"
                    >
                      🎮 Quay lại chơi game
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Đổi tài khoản Google
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <DriveRecordsView
                isTeacher={true}
                teacherEmail={TEACHER_EMAIL}
                hasDriveToken={Boolean(driveToken)}
                runs={firestoreRuns}
                driveFile={driveFile}
                driveFolder={driveFolder}
                isLoading={isLoadingRuns || isLoadingDrive}
                error={driveError}
                onConnectDrive={() => void handleConnectTeacherDrive()}
                onRefreshDrive={() => {
                  if (user) void loadTeacherData(user);
                }}
                onRequestSyncAllToDrive={() => {
                  if (!driveToken) {
                    void handleConnectTeacherDrive();
                  } else {
                    setPendingAction({
                      kind: 'syncAllToDrive',
                      runs: firestoreRuns,
                    });
                  }
                }}
                onRequestAddRecord={(input) => setPendingAction({ kind: 'submitRun', input })}
                onRequestDeleteRun={(run) => setPendingAction({ kind: 'deleteRun', run })}
                onRequestDeleteFile={() => {
                  if (driveFile) {
                    setPendingAction({ kind: 'deleteDriveFile', file: driveFile });
                  }
                }}
                onPlayGame={() => setActiveTab('game')}
              />
            )}
          </>
        )}
      </div>

      {/* Explicit Confirmation Dialog for Submissions, Drive Syncs & Deletions */}
      <ConfirmDialog
        open={pendingAction !== null}
        variant={
          pendingAction?.kind === 'submitRun' || pendingAction?.kind === 'syncAllToDrive'
            ? 'save'
            : 'danger'
        }
        isLoading={isMutating}
        title={
          pendingAction?.kind === 'submitRun'
            ? 'Nộp kết quả cho Giáo viên?'
            : pendingAction?.kind === 'syncAllToDrive'
            ? 'Lưu hồ sơ cả lớp vào Google Drive của bạn?'
            : pendingAction?.kind === 'deleteRun'
            ? 'Xóa kết quả học sinh này?'
            : 'Xóa tệp hồ sơ khỏi Google Drive?'
        }
        description={
          pendingAction?.kind === 'submitRun'
            ? isTeacher && driveToken
              ? `Kết quả sẽ được lưu vào danh sách lớp và đồng bộ vào tệp "${DRIVE_FILE_NAME}" trên Google Drive của bạn (${TEACHER_EMAIL}).`
              : `Kết quả (Tên, Lớp, Số điểm và Thành tích) sẽ được gửi trực tiếp cho Giáo viên (${TEACHER_EMAIL}) mà em không cần đăng nhập Google.`
            : pendingAction?.kind === 'syncAllToDrive'
            ? `Hệ thống sẽ ${
                driveFile ? 'cập nhật' : 'tạo mới'
              } tệp "${DRIVE_FILE_NAME}" trong thư mục "${DRIVE_FOLDER_NAME}" trên Google Drive của bạn (${TEACHER_EMAIL}).`
            : pendingAction?.kind === 'deleteRun'
            ? `Thao tác này sẽ xóa lượt nộp của học sinh khỏi danh sách lớp.`
            : `Thao tác này sẽ xóa vĩnh viễn tệp "${
                pendingAction?.file.name ?? DRIVE_FILE_NAME
              }" khỏi Google Drive của bạn.`
        }
        details={
          pendingAction?.kind === 'submitRun'
            ? [
                { label: 'Tên học sinh', value: pendingAction.input.name },
                { label: 'Lớp', value: pendingAction.input.className },
                { label: 'Số điểm', value: `${pendingAction.input.score} điểm` },
                {
                  label: 'Trả lời đúng',
                  value: `${pendingAction.input.correct}/${pendingAction.input.total} câu (Combo x${pendingAction.input.maxCombo})`,
                },
                { label: 'Thành tích', value: pendingAction.input.achievement },
              ]
            : pendingAction?.kind === 'syncAllToDrive'
            ? [
                { label: 'Tài khoản Drive đích', value: TEACHER_EMAIL },
                { label: 'Tệp Google Drive', value: DRIVE_FILE_NAME },
                { label: 'Tổng số lượt lưu', value: `${pendingAction.runs.length} lượt` },
              ]
            : pendingAction?.kind === 'deleteRun'
            ? [
                { label: 'Tên học sinh', value: pendingAction.run.name },
                { label: 'Lớp', value: pendingAction.run.className },
                { label: 'Số điểm', value: `${pendingAction.run.score} điểm` },
              ]
            : pendingAction?.kind === 'deleteDriveFile'
            ? [
                { label: 'Tệp trên Drive', value: pendingAction.file.name },
                { label: 'Thư mục', value: DRIVE_FOLDER_NAME },
              ]
            : undefined
        }
        confirmLabel={
          pendingAction?.kind === 'submitRun'
            ? 'Xác nhận nộp kết quả'
            : pendingAction?.kind === 'syncAllToDrive'
            ? 'Xác nhận lưu vào Drive của tôi'
            : pendingAction?.kind === 'deleteRun'
            ? 'Xác nhận xóa'
            : 'Xác nhận xóa tệp'
        }
        onConfirm={() => void executeConfirmedAction()}
        onCancel={() => {
          if (!isMutating) setPendingAction(null);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
