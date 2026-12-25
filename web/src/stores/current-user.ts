import { create } from "zustand";
import { me } from "@/api/auth";
import { updatePreferences, type User, type UserPreferences } from "@/api/user";

interface CurrentUserStore {
  user: User | null;
  fetchUser: () => Promise<User | null>;
  /** Changes some of the user's preferences; the server stores them as a whole. */
  savePreferences: (patch: UserPreferences) => Promise<void>;
  resetCurrentUser: () => void;
}

export const useCurrentUserStore = create<CurrentUserStore>((set, get) => ({
  user: null,
  fetchUser: async () => {
    try {
      const loginedUser = await me();
      set({ user: loginedUser });
      if (loginedUser?.preferences) {
        const { lang, theme, primaryColor } = loginedUser.preferences;
        if (theme) localStorage.setItem("theme", theme);
        if (primaryColor) localStorage.setItem("primaryColor", primaryColor);
        if (lang) localStorage.setItem("i18nextLng", lang);
      }
      return loginedUser;
    } catch(e) {
      set({ user: null });
      return null;
    }
  },
  savePreferences: async (patch) => {
    const { user } = get();
    if (!user) return;
    const next = { ...user, preferences: { ...user.preferences, ...patch } };
    set({ user: next });
    await updatePreferences(next);
  },
  resetCurrentUser: () => {
    set({
      user: null,
    })
  }
}));