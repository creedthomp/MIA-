import { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabase } from "@/services/supabase";
import { COLORS, FONT } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

// Landing page for the confirmation email (supabase/templates/confirmation.html).
// Verifying the token signs the player in; the auth guard then takes them to /play.
export default function ConfirmScreen() {
  const router = useRouter();
  const { token_hash, type } = useLocalSearchParams<{ token_hash?: string; type?: string }>();
  const [failed, setFailed] = useState(false);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (!token_hash) { setFailed(true); return; }
    supabase.auth
      .verifyOtp({ token_hash, type: (type ?? "email") as EmailOtpType })
      .then(({ error }) => { if (error) setFailed(true); });
  }, [token_hash, type]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", padding: 24 }}>
      {failed ? (
        <View style={{ width: "100%", maxWidth: 360 }}>
          <Text style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: "700", color: C.fg, letterSpacing: -1, marginBottom: 8 }}>
            That link didn't work.
          </Text>
          <Text style={{ fontFamily: MONO, fontSize: 15, color: C.fgMuted, lineHeight: 22, marginBottom: 28 }}>
            It may have expired or already been used. If you've confirmed before, just log in.
          </Text>
          <TouchableOpacity
            onPress={() => router.replace("/(auth)/login" as never)}
            style={{ backgroundColor: C.primary, borderRadius: 10, paddingVertical: 14, alignItems: "center" }}
          >
            <Text style={{ fontFamily: DISPLAY, color: C.onPrimary, fontWeight: "600", fontSize: 15 }}>Go to log in</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={{ alignItems: "center", gap: 14 }}>
          <ActivityIndicator color={C.accent} />
          <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgMuted }}>Confirming your email…</Text>
        </View>
      )}
    </View>
  );
}
