import { ActivityIndicator, Modal, Text, TouchableOpacity, View } from "react-native";

import { COLORS, FONT } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

interface ConfirmDialogProps {
  visible: boolean;
  eyebrow: string;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

// In-app yes/no prompt. React Native's Alert is a no-op on web, so the app
// draws its own.
export function ConfirmDialog({
  visible,
  eyebrow,
  title,
  body,
  confirmLabel,
  cancelLabel = "Stay",
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (!busy) onCancel(); }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, backgroundColor: C.scrim }}>
        <View style={{ width: "100%", maxWidth: 400, backgroundColor: C.surface, borderRadius: 20, padding: 28, borderWidth: 1, borderColor: C.border }}>
          <Text style={{ fontFamily: MONO, fontSize: 10, letterSpacing: 3, color: C.danger, textTransform: "uppercase", marginBottom: 10 }}>
            {eyebrow}
          </Text>
          <Text style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: "700", color: C.fg, letterSpacing: -0.5, marginBottom: 8 }}>
            {title}
          </Text>
          <Text style={{ fontFamily: MONO, fontSize: 14, lineHeight: 21, color: C.fgMuted, marginBottom: 24 }}>
            {body}
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <TouchableOpacity
              onPress={onCancel}
              disabled={busy}
              style={{ flex: 1, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingVertical: 13, alignItems: "center" }}
            >
              <Text style={{ fontFamily: DISPLAY, color: C.fg, fontWeight: "600", fontSize: 14 }}>{cancelLabel}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onConfirm}
              disabled={busy}
              style={{ flex: 1, backgroundColor: C.danger, borderRadius: 10, paddingVertical: 13, alignItems: "center", opacity: busy ? 0.7 : 1 }}
            >
              {busy
                ? <ActivityIndicator color={C.onAccent} size="small" />
                : <Text style={{ fontFamily: DISPLAY, color: C.onAccent, fontWeight: "600", fontSize: 14 }}>{confirmLabel}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
