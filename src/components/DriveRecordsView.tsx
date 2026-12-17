import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  CloudUpload,
  ExternalLink,
  FolderOpen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { type ClassroomRun } from '../lib/classroomStore';
import {
  DRIVE_FILE_NAME,
  DRIVE_FOLDER_NAME,
  type DriveFileMeta,
} from '../lib/googleDriveRecords';

interface DriveRecordsViewProps {
  isTeacher: boolean;
  teacherEmail: string;
  hasDriveToken: boolean;
  runs: ClassroomRun[];
  driveFile: DriveFileMeta | null;
  driveFolder: DriveFileMeta | null;
  isLoading: boolean;
  error: string | null;
  onConnectDrive: () => void;
  onRefreshDrive: () => void;
  onRequestSyncAllToDrive: () => void;
  onRequestAddRecord: (record: {
    name: string;
    className: string;
    score: number;
    correct: number;
    total: number;
    maxCombo: number;
    achievement: string;
    victory: boolean;
    timeText: string;
  }) => void;
  onRequestDeleteRun: (run: ClassroomRun) => void;
  onRequestDeleteFile: () => void;
  onPlayGame: () => void;
}

export const DriveRecordsView: React.FC<DriveRecordsViewProps> = ({
  isTeacher,
  teacherEmail,
  hasDriveToken,
  runs,
  driveFile,
  driveFolder,
  isLoading,
  error,
  onConnectDrive,
  onRefreshDrive,
  onRequestSyncAllToDrive,
  onRequestAddRecord,
  onRequestDeleteRun,
  onRequestDeleteFile,
  onPlayGame,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'recent' | 'score' | 'class'>('recent');
  const [showAddForm, setShowAddForm] = useState(false);

  const [formName, setFormName] = useState('');
  const [formClass, setFormClass] = useState('');
  const [formScore, setFormScore] = useState('100');
  const [formCorrect, setFormCorrect] = useState('24');
  const [formTotal, setFormTotal] = useState('24');
  const [formMaxCombo, setFormMaxCombo] = useState('5');
  const [formAchievement, setFormAchievement] = useState('🏆 Về đích Vinh Quang');
  const [formVictory, setFormVictory] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const classes = useMemo(() => {
    const set = new Set<string>();
    runs.forEach((r) => {
      if (r.className) set.add(r.className);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [runs]);

  const stats = useMemo(() => {
    const highScore = runs.reduce((max, r) => Math.max(max, r.score), 0);
    const victories = runs.filter((r) => r.victory).length;
    const unsyncedCount = runs.filter((r) => !r.syncedToDrive).length;
    return {
      total: runs.length,
      highScore,
      victories,
      unsyncedCount,
      classCount: classes.length,
    };
  }, [runs, classes.length]);

  const filteredRuns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return runs
      .filter((r) => {
        if (classFilter !== 'ALL' && r.className !== classFilter) return false;
        if (!q) return true;
        return (
          r.name.toLowerCase().includes(q) ||
          r.className.toLowerCase().includes(q) ||
          r.achievement.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'score') {
          if (b.score !== a.score) return b.score - a.score;
          return b.playedAt.localeCompare(a.playedAt);
        }
        if (sortBy === 'class') {
          const cmp = a.className.localeCompare(b.className, 'vi');
          if (cmp !== 0) return cmp;
          return b.score - a.score;
        }
        return b.playedAt.localeCompare(a.playedAt);
      });
  }, [runs, searchQuery, classFilter, sortBy]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    const cleanClass = formClass.trim();
    if (!cleanName || !cleanClass) {
      setFormError('Vui lòng nhập đầy đủ Tên học sinh và Lớp.');
      return;
    }
    const parsedScore = Math.max(0, Math.round(Number(formScore) || 0));
    const parsedCorrect = Math.max(0, Math.min(24, Math.round(Number(formCorrect) || 0)));
    const parsedTotal = Math.max(
      parsedCorrect,
      Math.min(24, Math.round(Number(formTotal) || 0))
    );
    const parsedCombo = Math.max(0, Math.min(24, Math.round(Number(formMaxCombo) || 0)));

    setFormError(null);
    setShowAddForm(false);
    onRequestAddRecord({
      name: cleanName,
      className: cleanClass,
      score: parsedScore,
      correct: parsedCorrect,
      total: parsedTotal,
      maxCombo: parsedCombo,
      achievement: formAchievement.trim() || 'Hoàn thành bài học',
      victory: formVictory,
      timeText: '00:00',
    });
    setFormName('');
  };

  return (
    <div className="h-full overflow-y-auto bg-gradient-to-b from-amber-50 via-orange-50/40 to-sky-50 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-4">
        {/* Top Banner: Teacher Google Drive Sync vs Student Submission History */}
        {isTeacher ? (
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-amber-300 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-800">
                  👩‍🏫 Tài khoản Giáo viên: {teacherEmail}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-100 px-2.5 py-1 text-xs font-extrabold text-sky-800">
                  <FolderOpen className="h-3.5 w-3.5" />
                  {driveFolder?.name || DRIVE_FOLDER_NAME} / {driveFile?.name || DRIVE_FILE_NAME}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-medium text-slate-600">
                {driveFile?.modifiedTime
                  ? `Tệp trên Google Drive của bạn cập nhật lúc: ${new Date(
                      driveFile.modifiedTime
                    ).toLocaleString('vi-VN')}`
                  : 'Mọi học sinh khi bấm Nộp kết quả sẽ gửi về danh sách lớp này. Nhấn Đồng bộ để lưu toàn bộ vào Google Drive của bạn.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!hasDriveToken ? (
                <button
                  type="button"
                  onClick={onConnectDrive}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-sky-700"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  Kết nối Google Drive của tôi
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onRequestSyncAllToDrive}
                  disabled={runs.length === 0}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CloudUpload className="h-3.5 w-3.5" />
                  {stats.unsyncedCount > 0
                    ? `Lưu ${stats.unsyncedCount} kết quả mới vào Drive của tôi`
                    : 'Cập nhật lại tệp Drive của tôi'}
                </button>
              )}

              {driveFile?.webViewLink && (
                <a
                  href={driveFile.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-extrabold text-sky-800 hover:bg-sky-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Mở tệp trên Drive
                </a>
              )}

              {hasDriveToken && (
                <button
                  type="button"
                  onClick={onRefreshDrive}
                  disabled={isLoading}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                  Kiểm tra Drive
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowAddForm((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm kết quả
              </button>

              {driveFile && hasDriveToken && (
                <button
                  type="button"
                  onClick={onRequestDeleteFile}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-extrabold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Xóa tệp Drive
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-sky-300 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-sky-100 px-2.5 py-1 text-xs font-extrabold text-sky-800">
                🎓 Chế độ Học sinh • Nộp kết quả cho Giáo viên ({teacherEmail})
              </div>
              <p className="mt-1.5 text-xs font-medium text-slate-600">
                Mỗi khi em hoàn thành lượt đua và nhấn nộp kết quả, điểm và thành tích của em sẽ được gửi về hồ sơ chung để Giáo viên lưu vào Google Drive của cô/thầy.
              </p>
            </div>
            <button
              type="button"
              onClick={onPlayGame}
              className="cursor-pointer self-start rounded-xl bg-orange-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-orange-600 sm:self-auto"
            >
              🎮 Quay lại chơi game
            </button>
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div className="flex flex-col gap-2 rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between">
            <span className="font-semibold">{error}</span>
            {isTeacher && (
              <button
                type="button"
                onClick={onConnectDrive}
                className="cursor-pointer self-start rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-rose-700 sm:self-auto"
              >
                Kết nối lại Google Drive
              </button>
            )}
          </div>
        )}

        {/* Manual Add Form (Teacher) */}
        {isTeacher && showAddForm && (
          <form
            onSubmit={handleManualSubmit}
            className="rounded-2xl border-2 border-emerald-300 bg-white p-4 shadow-sm"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-emerald-900">
                Thêm kết quả học sinh vào danh sách lớp
              </h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {formError && <p className="mb-2 text-xs font-bold text-rose-600">{formError}</p>}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Tên học sinh *</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ví dụ: Nguyễn Minh Anh"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Lớp *</label>
                <input
                  type="text"
                  value={formClass}
                  onChange={(e) => setFormClass(e.target.value)}
                  placeholder="Ví dụ: 6A1"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Số điểm</label>
                <input
                  type="number"
                  min={0}
                  value={formScore}
                  onChange={(e) => setFormScore(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Thành tích</label>
                <input
                  type="text"
                  value={formAchievement}
                  onChange={(e) => setFormAchievement(e.target.value)}
                  placeholder="🏆 Về đích Vinh Quang"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Số câu đúng</label>
                <input
                  type="number"
                  min={0}
                  max={24}
                  value={formCorrect}
                  onChange={(e) => setFormCorrect(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Tổng câu đã làm</label>
                <input
                  type="number"
                  min={0}
                  max={24}
                  value={formTotal}
                  onChange={(e) => setFormTotal(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">Combo Max</label>
                <input
                  type="number"
                  min={0}
                  max={24}
                  value={formMaxCombo}
                  onChange={(e) => setFormMaxCombo(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="flex items-end gap-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={formVictory}
                    onChange={(e) => setFormVictory(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Về đích
                </label>
                <button
                  type="submit"
                  className="flex-1 cursor-pointer rounded-xl bg-emerald-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-emerald-700"
                >
                  Thêm vào lớp
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Summary Stats */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-amber-200 bg-white p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <Users className="h-4 w-4 text-amber-600" />
              {isTeacher ? 'Tổng lượt học sinh nộp' : 'Số lượt em đã nộp'}
            </div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">{stats.total}</div>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-white p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <Trophy className="h-4 w-4 text-orange-500" />
              Điểm cao nhất
            </div>
            <div className="mt-1 text-2xl font-extrabold text-orange-600">{stats.highScore}</div>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-white p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <Award className="h-4 w-4 text-emerald-600" />
              Số lần về đích
            </div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-600">{stats.victories}</div>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-white p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <FolderOpen className="h-4 w-4 text-sky-600" />
              {isTeacher ? 'Chờ lưu lên Drive' : 'Số lớp của em'}
            </div>
            <div className="mt-1 text-2xl font-extrabold text-sky-700">
              {isTeacher ? stats.unsyncedCount : stats.classCount}
            </div>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="flex flex-col gap-2.5 rounded-2xl border border-amber-200 bg-white p-3 shadow-xs sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên học sinh, lớp hoặc thành tích..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm font-semibold text-slate-800 focus:border-amber-400 focus:bg-white focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 focus:border-amber-400 focus:outline-none"
              aria-label="Lọc theo lớp"
            >
              <option value="ALL">Tất cả lớp</option>
              {classes.map((cls) => (
                <option key={cls} value={cls}>
                  Lớp {cls}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'score' | 'class')}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 focus:border-amber-400 focus:outline-none"
              aria-label="Sắp xếp"
            >
              <option value="recent">Mới nhất</option>
              <option value="score">Điểm cao nhất</option>
              <option value="class">Theo tên lớp</option>
            </select>
          </div>
        </div>

        {/* Loading Skeleton / Empty State / Live Table */}
        {isLoading ? (
          <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-white p-4 shadow-xs">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-12 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : runs.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-white p-8 text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-2xl">
              📋
            </div>
            <h3 className="text-base font-extrabold text-slate-900">
              {isTeacher
                ? 'Chưa có học sinh nào nộp kết quả'
                : 'Em chưa nộp kết quả nào cho Giáo viên'}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
              {isTeacher
                ? 'Khi học sinh chơi Đua Đà Điểu và nhấn Nộp kết quả, tên, lớp, số điểm và thành tích của các em sẽ hiện ngay tại đây để bạn đồng bộ vào Google Drive của mình.'
                : 'Hãy quay lại trò chơi, nhập Tên và Lớp của em rồi hoàn thành một lượt đua để gửi kết quả cho Giáo viên nhé!'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onPlayGame}
                className="cursor-pointer rounded-xl bg-amber-500 px-4 py-2 text-sm font-extrabold text-white hover:bg-amber-600"
              >
                🎮 Vào chơi ngay
              </button>
              {isTeacher && (
                <button
                  type="button"
                  onClick={() => setShowAddForm(true)}
                  className="cursor-pointer rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-extrabold text-emerald-800 hover:bg-emerald-100"
                >
                  + Thêm kết quả thủ công
                </button>
              )}
            </div>
          </div>
        ) : filteredRuns.length === 0 ? (
          <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center text-sm font-semibold text-slate-600">
            Không có học sinh nào khớp với bộ lọc hiện tại.
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-amber-200 bg-amber-50 text-xs font-extrabold uppercase text-amber-900">
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Tên học sinh</th>
                    <th className="px-4 py-3">Lớp</th>
                    <th className="px-4 py-3">Số điểm</th>
                    <th className="px-4 py-3">Câu đúng / Combo</th>
                    <th className="px-4 py-3">Thành tích</th>
                    <th className="px-4 py-3">Trạng thái Drive</th>
                    <th className="px-4 py-3">Ngày nộp</th>
                    {isTeacher && <th className="px-4 py-3 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRuns.map((rec, index) => (
                    <tr key={rec.id} className="hover:bg-amber-50/40">
                      <td className="px-4 py-3 font-extrabold text-slate-500">{index + 1}</td>
                      <td className="px-4 py-3 font-extrabold text-slate-900">{rec.name}</td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded-lg bg-sky-100 px-2.5 py-0.5 text-xs font-extrabold text-sky-800">
                          {rec.className}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-extrabold text-orange-600">{rec.score}đ</td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-700">
                        <span className="text-emerald-700">
                          {rec.correct}/{rec.total} câu
                        </span>
                        <span className="mx-1.5 text-slate-300">•</span>
                        <span className="text-purple-700">🔥 x{rec.maxCombo}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                            rec.victory
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {rec.achievement}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {rec.syncedToDrive ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Đã vào Drive GV
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800">
                            <Clock className="h-3.5 w-3.5" />
                            Chờ GV lưu Drive
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-500">
                        {rec.playedAt ? new Date(rec.playedAt).toLocaleString('vi-VN') : '—'}
                      </td>
                      {isTeacher && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onRequestDeleteRun(rec)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50"
                            title="Xóa bản ghi này"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
