import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface SaveSuccessPopupProps {
  message: string | null;
  title?: string;
  variant?: 'success' | 'error';
  buttonLabel?: string;
  onClose: () => void;
  durationMs?: number;
}

const SaveSuccessPopup: React.FC<SaveSuccessPopupProps> = ({
  message,
  title,
  variant = 'success',
  buttonLabel,
  onClose,
  durationMs,
}) => {
  const isError = variant === 'error';
  const effectiveDuration = durationMs ?? (isError ? 4200 : 2400);
  const resolvedTitle = title ?? (isError ? 'Atenção!' : 'Salvo com sucesso!');
  const resolvedButtonLabel = buttonLabel ?? (isError ? 'Entendi' : 'Ok, continuar');

  useEffect(() => {
    if (!message) return;

    const timer = window.setTimeout(() => {
      onClose();
    }, effectiveDuration);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape' || e.key === 'Enter') {
        onClose();
      }
    };

    // Defer keydown binding so the Enter key that submitted a form never dismisses this popup on the same tick
    const keyBindTimer = window.setTimeout(() => {
      window.addEventListener('keydown', handleKeyDown);
    }, 180);

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(keyBindTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [message, effectiveDuration, onClose]);

  if (!message) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[150] bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in no-print"
      role={isError ? 'alertdialog' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden animate-popup-spring text-center px-7 pt-8 pb-7"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Animated Emblem (Emerald Check or Red X) */}
        <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
          <span
            aria-hidden="true"
            className={`absolute inset-1 rounded-full animate-check-ring-pulse ${
              isError ? 'bg-red-400/30' : 'bg-emerald-400/30'
            }`}
          />
          <div
            className={`relative w-16 h-16 rounded-full flex items-center justify-center animate-check-badge-pop ${
              isError ? 'bg-red-50' : 'bg-emerald-50'
            }`}
          >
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
                stroke={isError ? '#ef4444' : '#10b981'}
                strokeWidth="3"
                strokeLinecap="round"
                className="animate-check-circle"
              />
              {isError ? (
                <>
                  <path
                    d="M19.5 19.5L36.5 36.5"
                    stroke="#dc2626"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    className="animate-cross-line-1"
                  />
                  <path
                    d="M36.5 19.5L19.5 36.5"
                    stroke="#dc2626"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    className="animate-cross-line-2"
                  />
                </>
              ) : (
                <path
                  d="M17.5 29.2L24.5 36.2L39 20.8"
                  stroke="#059669"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="animate-check-mark"
                />
              )}
            </svg>
          </div>
        </div>

        <h3 className="mt-5 text-lg font-display font-bold text-slate-900">
          {resolvedTitle}
        </h3>
        <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
          {message}
        </p>

        <button
          type="button"
          onClick={onClose}
          className={`mt-6 w-full py-2.5 px-4 rounded-xl active:scale-[0.99] text-white text-sm font-medium transition-all cursor-pointer ${
            isError
              ? 'bg-red-600 hover:bg-red-700'
              : 'bg-orange-600 hover:bg-orange-700'
          }`}
        >
          {resolvedButtonLabel}
        </button>

        {/* Auto-dismiss progress indicator */}
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-100 overflow-hidden">
          <div
            className={`h-full origin-left animate-progress-shrink ${
              isError ? 'bg-red-500' : 'bg-emerald-500'
            }`}
            style={{ animationDuration: `${effectiveDuration}ms` }}
          />
        </div>
      </div>
    </div>,
    document.body
  );
};

export default SaveSuccessPopup;
