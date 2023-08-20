import { create } from 'zustand';

export interface Toast {
  id: number;
  kind: 'info' | 'error';
  message: string;
}

interface ToastState {
  toasts: Toast[];
  dismiss: (id: number) => void;
}

const VISIBLE_FOR_MS = 5000;
let nextId = 1;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}));

function show(kind: Toast['kind'], message: string): void {
  const id = nextId++;
  useToastStore.setState((state) => ({ toasts: [...state.toasts, { id, kind, message }] }));
  setTimeout(() => useToastStore.getState().dismiss(id), VISIBLE_FOR_MS);
}

export const toast = {
  info: (message: string) => show('info', message),
  error: (message: string) => show('error', message),
};
