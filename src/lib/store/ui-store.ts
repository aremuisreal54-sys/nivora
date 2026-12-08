import { create } from "zustand";

interface UIState {
  novaDrawerOpen: boolean;
  novaDraft: string | null;
  quickCaptureOpen: boolean;
  onboardingOpen: boolean;
  sidebarCollapsed: boolean;
  activeSpaceId: string | "all";
  setNovaDrawerOpen: (open: boolean) => void;
  setNovaDraft: (draft: string | null) => void;
  toggleNovaDrawer: () => void;
  setQuickCaptureOpen: (open: boolean) => void;
  setOnboardingOpen: (open: boolean) => void;
  toggleSidebarCollapsed: () => void;
  setActiveSpaceId: (spaceId: string | "all") => void;
}

export const useUIStore = create<UIState>((set) => ({
  novaDrawerOpen: false,
  novaDraft: null,
  quickCaptureOpen: false,
  onboardingOpen: false,
  sidebarCollapsed: false,
  activeSpaceId: "all",
  setNovaDrawerOpen: (open) => set({ novaDrawerOpen: open }),
  setNovaDraft: (novaDraft) => set({ novaDraft }),
  toggleNovaDrawer: () =>
    set((state) => ({ novaDrawerOpen: !state.novaDrawerOpen })),
  setQuickCaptureOpen: (open) => set({ quickCaptureOpen: open }),
  setOnboardingOpen: (open) => set({ onboardingOpen: open }),
  toggleSidebarCollapsed: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setActiveSpaceId: (activeSpaceId) => set({ activeSpaceId }),
}));
