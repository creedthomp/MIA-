import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { Slot, useRouter, useSegments } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { FiraSans_400Regular } from "@expo-google-fonts/fira-sans/400Regular";
import { FiraSans_500Medium } from "@expo-google-fonts/fira-sans/500Medium";
import { FiraSans_600SemiBold } from "@expo-google-fonts/fira-sans/600SemiBold";
import { FiraSans_700Bold } from "@expo-google-fonts/fira-sans/700Bold";
import { Fredoka_500Medium } from "@expo-google-fonts/fredoka/500Medium";
import { Fredoka_600SemiBold } from "@expo-google-fonts/fredoka/600SemiBold";
import { Fredoka_700Bold } from "@expo-google-fonts/fredoka/700Bold";
import { supabase } from "@/services/supabase";
import { useStore, settingsHydrated } from "@/services/store";
import { WEB_FONTS_URL, colorScheme } from "@/theme";
import { fetchProfile } from "@/services/authService";

SplashScreen.preventAutoHideAsync().catch(() => {});

// Web gets the brochure fonts from Google Fonts (all weights, so fontWeight
// works). app/+html.tsx links them for static output; the SPA export ignores
// that file, so add the stylesheet here too.
if (Platform.OS === "web" && typeof document !== "undefined" && !document.querySelector(`link[href="${WEB_FONTS_URL}"]`)) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = WEB_FONTS_URL;
  document.head.appendChild(link);
}

// Web hover feedback for every button: touchables render as tabindex=0
// elements (disabled ones carry aria-disabled). Mouse-only via (hover: hover).
const HOVER_CSS = `
[tabindex="0"]:not([aria-disabled="true"]), button:not(:disabled) {
  transition: transform 120ms ease, filter 120ms ease, opacity 150ms ease;
}
@media (hover: hover) {
  [tabindex="0"]:not([aria-disabled="true"]):hover, button:not(:disabled):hover {
    filter: brightness(1.12);
    transform: translateY(-1px);
  }
}
[tabindex="0"]:not([aria-disabled="true"]):active, button:not(:disabled):active {
  filter: brightness(0.95);
  transform: translateY(0) scale(0.98);
}
`;
if (Platform.OS === "web" && typeof document !== "undefined" && !document.getElementById("mia-hover")) {
  const style = document.createElement("style");
  style.id = "mia-hover";
  style.textContent = HOVER_CSS;
  document.head.appendChild(style);
}

// Native: specific weights, registered under these names (see FONT in theme.ts)
const NATIVE_FONTS: Record<string, number> = Platform.OS === "web" ? {} : {
  FiraSans_400Regular,
  FiraSans_500Medium,
  FiraSans_600SemiBold,
  FiraSans_700Bold,
  Fredoka_500Medium,
  Fredoka_600SemiBold,
  Fredoka_700Bold,
};

function AuthGuard() {
  const router = useRouter();
  const segments = useSegments();
  const { user, isAuthLoading, setSession, setProfile } = useStore();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) fetchProfile(session.user.id).then(setProfile);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session?.user) fetchProfile(session.user.id).then(setProfile);
      else setProfile(null);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (isAuthLoading) return;
    // Reset-password signs the player in first, then asks for the new password
    const inAuth    = segments[0] === "(auth)" && segments[1] !== "reset-password";
    const onLanding = segments[0] === "(tabs)" && !segments[1];
    const onHub     = segments[0] === "(tabs)" && segments[1] === "play";
    const onLobby   = segments[0] === "lobby";
    const onGame    = segments[0] === "game";

    if (!user) {
      if (onHub || onLobby || onGame) router.replace("/(tabs)");
    } else {
      if (inAuth || onLanding) router.replace("/(tabs)/play");
    }
  }, [user, isAuthLoading, segments]);

  return null;
}

export default function RootLayout() {
  // A font that fails to load falls back to the system face rather than
  // holding the splash forever
  const [fontsLoaded, fontError] = useFonts(NATIVE_FONTS);
  // The saved color profile must be applied before anything paints
  const [settingsReady, setSettingsReady] = useState(false);
  useEffect(() => { settingsHydrated.then(() => setSettingsReady(true)); }, []);
  const palette = useStore((s) => s.palette);
  const ready = (fontsLoaded || fontError != null) && settingsReady;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style={colorScheme() === "light" ? "dark" : "light"} />
      <AuthGuard />
      {/* COLORS is mutated in place by the palette toggle; remounting the tree
          on `palette` makes every screen re-read it. The URL is unchanged, so
          the current route survives. */}
      <View key={palette} style={{ flex: 1 }}>
        <Slot />
      </View>
    </SafeAreaProvider>
  );
}
