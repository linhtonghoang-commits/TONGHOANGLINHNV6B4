import React from 'react';
import { AlertTriangle, CloudUpload, Trash2, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: Array<{ label: string; value: string }>;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'save' | 'danger';
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  details,
  confirmLabel,
  cancelLabel = 'Hủy',
  variant = 'save',
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  const isDanger = variant === 'danger';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-amber-300 bg-white p-5 shadow-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isDanger ? 'bg-rose-100 text-rose-600' : 'bg-sky-100 text-sky-600'
              }`}
            >
              {isDanger ? <Trash2 className="h-5 w-5" /> : <CloudUpload className="h-5 w-5" />}
            </div>
            <h3 id="confirm-dialog-title" className="text-base font-extrabold text-slate-900">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-3 text-sm leading-relaxed text-slate-700">{description}</p>

        {details && details.length > 0 && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs">
            <dl className="space-y-1.5">
              {details.map((item) => (
                <div key={item.label} className="flex items-start justify-between gap-3">
                  <dt className="font-bold text-amber-900">{item.label}:</dt>
                  <dd className="text-right font-semibold text-slate-800">{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {isDanger && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Thao tác này sẽ cập nhật hoặc xóa dữ liệu trực tiếp trên Google Drive.</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`cursor-pointer rounded-xl px-4 py-2 text-sm font-extrabold text-white shadow-sm disabled:opacity-60 ${
              isDanger
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {isLoading ? 'Đang xử lý...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
