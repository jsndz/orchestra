import { create } from "zustand";

interface ModalStore {
  commandPaletteOpen: boolean;
  templatesOpen: boolean;
  mcpOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  toggleCommandPalette: () => void;
  setTemplatesOpen: (open: boolean) => void;
  setMcpOpen: (open: boolean) => void;
}

export const useModalStore = create<ModalStore>((set) => ({
  commandPaletteOpen: false,
  templatesOpen: false,
  mcpOpen: false,
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  toggleCommandPalette: () =>
    set((s) => ({ commandPaletteOpen: !s.commandPaletteOpen })),
  setTemplatesOpen: (open) => set({ templatesOpen: open }),
  setMcpOpen: (open) => set({ mcpOpen: open }),
}));
