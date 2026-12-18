import { create } from "zustand";
import { createStarterStrategy, type StrategyDefinition } from "@girnt/strategy-schema";

interface WorkspaceState {
  sessionToken: string | null;
  authenticatedAddress: string | null;
  userId: string | null;
  userRole: "user" | "admin";
  displayName: string | null;
  darkWorkspace: boolean;
  activeStrategy: StrategyDefinition;
  activeStrategyId: string | null;

  setSession: (params: {
    token: string | null;
    address: string | null;
    userId: string | null;
    role?: "user" | "admin";
    displayName?: string | null;
  }) => void;
  clearSession: () => void;
  setDarkWorkspace: (dark: boolean) => void;
  setActiveStrategy: (strategy: StrategyDefinition, strategyId?: string | null) => void;
}

const STORAGE_TOKEN_KEY = "girnt_auth_token";
const STORAGE_ADDR_KEY = "girnt_auth_address";

function readInitialStorage(key: string): string | null {
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  sessionToken: readInitialStorage(STORAGE_TOKEN_KEY),
  authenticatedAddress: readInitialStorage(STORAGE_ADDR_KEY),
  userId: null,
  userRole: "user",
  displayName: null,
  darkWorkspace: false,
  activeStrategy: createStarterStrategy("BTC/USD"),
  activeStrategyId: null,

  setSession: ({ token, address, userId, role = "user", displayName = null }) => {
    try {
      if (typeof window !== "undefined") {
        if (token) window.localStorage.setItem(STORAGE_TOKEN_KEY, token);
        else window.localStorage.removeItem(STORAGE_TOKEN_KEY);

        if (address) window.localStorage.setItem(STORAGE_ADDR_KEY, address.toLowerCase());
        else window.localStorage.removeItem(STORAGE_ADDR_KEY);
      }
    } catch {
      /* ignore storage errors */
    }
    set({
      sessionToken: token,
      authenticatedAddress: address ? address.toLowerCase() : null,
      userId,
      userRole: role,
      displayName,
    });
  },

  clearSession: () => {
    try {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(STORAGE_TOKEN_KEY);
        window.localStorage.removeItem(STORAGE_ADDR_KEY);
      }
    } catch {
      /* ignore */
    }
    set({
      sessionToken: null,
      authenticatedAddress: null,
      userId: null,
      userRole: "user",
      displayName: null,
    });
  },

  setDarkWorkspace: (dark) => set({ darkWorkspace: dark }),

  setActiveStrategy: (strategy, strategyId = null) =>
    set({ activeStrategy: strategy, activeStrategyId: strategyId }),
}));
