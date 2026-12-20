import AsyncStorage from "@react-native-async-storage/async-storage";
import { applyPalette, type PaletteId } from "@/theme";

export const EMOTES_MUTED_KEY = "mia.settings.emotesMuted";
export const PALETTE_KEY = "mia.settings.palette";

export interface SettingsSlice {
  emotesMuted: boolean;
  setEmotesMuted: (muted: boolean) => void;
  // UI color profile (theme.ts PALETTES). The root layout keys the tree on
  // it, so changing it re-renders every screen with the new COLORS.
  palette: PaletteId;
  setPalette: (id: PaletteId) => void;
}

export const createSettingsSlice = (
  set: (fn: (state: SettingsSlice) => Partial<SettingsSlice>) => void
): SettingsSlice => ({
  emotesMuted: false,
  palette: "arcade",

  setEmotesMuted: (muted) => {
    AsyncStorage.setItem(EMOTES_MUTED_KEY, muted ? "1" : "0").catch(() => {});
    set(() => ({ emotesMuted: muted }));
  },

  setPalette: (id) => {
    AsyncStorage.setItem(PALETTE_KEY, id).catch(() => {});
    applyPalette(id);
    set(() => ({ palette: id }));
  },
});
