import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Đã xảy ra lỗi ngoài ý muốn.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex h-screen w-screen items-center justify-center bg-amber-50 p-4">
          <div className="w-full max-w-md rounded-3xl border-4 border-rose-300 bg-white p-6 text-center shadow-xl">
            <div className="mb-2 text-3xl">⚠️</div>
            <h2 className="text-lg font-extrabold text-rose-700">Có lỗi xảy ra</h2>
            <p className="mt-2 break-words text-xs text-slate-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 cursor-pointer rounded-xl bg-amber-500 px-4 py-2 text-sm font-extrabold text-white hover:bg-amber-600"
            >
              Tải lại trang
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
