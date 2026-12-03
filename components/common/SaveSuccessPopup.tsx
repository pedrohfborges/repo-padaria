import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface SaveSuccessPopupProps {
  message: string | null;
  title?: string;
  onClose: () => void;
  durationMs?: number;
}

const SaveSuccessPopup: React.FC<SaveSuccessPopupProps> = ({
  message,
  title = 'Salvo com sucesso!',
  onClose,
  durationMs = 2400,
}) => {
  useEffect(() => {
    if (!message) return;

    const timer = window.setTimeout(() => {
      onClose();
    }, durationMs);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [message, durationMs, onClose]);

  if (!message) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in no-print"
      role="status"
      aria-live="polite"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden animate-popup-spring text-center px-7 pt-8 pb-7"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Animated Emerald Check Emblem */}
        <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
          <span
            aria-hidden="true"
            className="absolute inset-1 rounded-full bg-emerald-400/30 animate-check-ring-pulse"
          />
          <div className="relative w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center animate-check-badge-pop">
            <svg
              viewBox="0 0 56 56"
              className="w-16 h-16"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="28"
                cy="28"
                r="25"
                stroke="#10b981"
                strokeWidth="3"
                strokeLinecap="round"
                className="animate-check-circle"
              />
              <path
                d="M17.5 29.2L24.5 36.2L39 20.8"
                stroke="#059669"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="animate-check-mark"
              />
            </svg>
          </div>
        </div>

        <h3 className="mt-5 text-lg font-display font-bold text-slate-900">
          {title}
        </h3>
        <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
          {message}
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 active:scale-[0.99] text-white text-sm font-medium transition-all cursor-pointer"
        >
          Ok, continuar
        </button>

        {/* Auto-dismiss progress indicator */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-emerald-500 origin-left animate-progress-shrink"
            style={{ animationDuration: `${durationMs}ms` }}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};

export default SaveSuccessPopup;
