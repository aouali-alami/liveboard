import { useToastStore } from '../stores/toasts';

export function Toasts() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <button
          key={toast.id}
          type="button"
          onClick={() => dismiss(toast.id)}
          className={`pointer-events-auto max-w-md rounded-md px-4 py-2.5 text-left text-sm font-medium text-white shadow-lifted ${
            toast.kind === 'error' ? 'bg-danger' : 'bg-ink'
          }`}
        >
          {toast.message}
        </button>
      ))}
    </div>
  );
}
