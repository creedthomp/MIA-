import { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { supabase } from "@/services/supabase";
import { COLORS, FONT } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

type Stage = "verifying" | "ready" | "failed";

// Landing page for the password-reset email (supabase/templates/recovery.html).
// The token signs the player in; the auth guard leaves this screen alone so
// they can pick a new password before going to /play.
export default function ResetPasswordScreen() {
  const router = useRouter();
  const { token_hash } = useLocalSearchParams<{ token_hash?: string }>();
  const [stage, setStage] = useState<Stage>("verifying");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (!token_hash) { setStage("failed"); return; }
    supabase.auth
      .verifyOtp({ token_hash, type: "recovery" })
      .then(({ error: e }) => setStage(e ? "failed" : "ready"));
  }, [token_hash]);

  async function save() {
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
    setError(null);
    setSaving(true);
    const { error: e } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (e) { setError(e.message); return; }
    router.replace("/(tabs)/play" as never);
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", padding: 24 }}>
      {stage === "verifying" && (
        <View style={{ alignItems: "center", gap: 14 }}>
          <ActivityIndicator color={C.accent} />
          <Text style={{ fontFamily: MONO, fontSize: 12, color: C.fgMuted }}>Checking your link…</Text>
        </View>
      )}

      {stage === "failed" && (
        <View style={{ width: "100%", maxWidth: 360 }}>
          <Text style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: "700", color: C.fg, letterSpacing: -1, marginBottom: 8 }}>
            That link didn't work.
          </Text>
          <Text style={{ fontFamily: MONO, fontSize: 15, color: C.fgMuted, lineHeight: 22, marginBottom: 28 }}>
            Reset links expire after an hour and work once. Ask for a new one from the log-in page.
          </Text>
          <TouchableOpacity
            onPress={() => router.replace("/(auth)/login" as never)}
            style={{ backgroundColor: C.primary, borderRadius: 10, paddingVertical: 14, alignItems: "center" }}
          >
            <Text style={{ fontFamily: DISPLAY, color: C.onPrimary, fontWeight: "600", fontSize: 15 }}>Go to log in</Text>
          </TouchableOpacity>
        </View>
      )}

      {stage === "ready" && (
        <View style={{ width: "100%", maxWidth: 360 }}>
          <Text style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: "700", color: C.fg, letterSpacing: -1, marginBottom: 8 }}>
            Choose a new password.
          </Text>
          <Text style={{ fontFamily: MONO, fontSize: 15, color: C.fgMuted, marginBottom: 28 }}>
            At least 6 characters.
          </Text>
          <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 8 }}>
            New password
          </Text>
          <TextInput
            style={{ backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.border, borderRadius: 10, paddingVertical: 13, paddingHorizontal: 16, color: C.fg, fontFamily: MONO, fontSize: 15 }}
            placeholder="••••••••"
            placeholderTextColor={C.fgFaint}
            secureTextEntry
            autoFocus
            value={password}
            onChangeText={(t) => { setPassword(t); setError(null); }}
            onSubmitEditing={save}
          />
          {error && (
            <Text style={{ fontFamily: MONO, fontSize: 12, color: C.danger, marginTop: 10 }}>{error}</Text>
          )}
          <TouchableOpacity
            onPress={save}
            disabled={saving}
            style={{ backgroundColor: C.primary, borderRadius: 10, paddingVertical: 14, alignItems: "center", marginTop: 20, opacity: saving ? 0.7 : 1 }}
          >
            {saving ? <ActivityIndicator color={C.onPrimary} /> : (
              <Text style={{ fontFamily: DISPLAY, color: C.onPrimary, fontWeight: "600", fontSize: 15 }}>Save and play</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
