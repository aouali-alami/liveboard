import type { AuthSession } from '@liveboard/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AuthState {
  token: string | null;
  user: AuthSession['user'] | null;
  signIn: (session: AuthSession) => void;
  signOut: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      signIn: (session) => set({ token: session.accessToken, user: session.user }),
      signOut: () => set({ token: null, user: null }),
    }),
    { name: 'liveboard.session' },
  ),
);
