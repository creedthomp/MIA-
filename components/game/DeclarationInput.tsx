import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity } from "react-native";
import { ALL_DECLARATIONS, formatDeclaration, isValidDeclaration } from "@/utils/declarations";
import type { Declaration } from "@/types/game";

import { COLORS, FONT } from "@/theme";

const C = COLORS;
const MONO = FONT.brand;
const DISPLAY = FONT.display;

interface Props {
  currentDeclaration: Declaration | null;
  onDeclare: (d: Declaration) => void;
  disabled?: boolean;
}

function parse(text: string): Declaration | null {
  if (text.length !== 2) return null;
  const n = parseInt(text, 10);
  return ALL_DECLARATIONS.includes(n as Declaration) ? (n as Declaration) : null;
}

function suggest(text: string): Declaration | null {
  if (text.length !== 2) return null;
  const reversed = parseInt(text[1] + text[0], 10);
  return ALL_DECLARATIONS.includes(reversed as Declaration) ? (reversed as Declaration) : null;
}

export function DeclarationInput({ currentDeclaration, onDeclare, disabled }: Props) {
  const [text, setText] = useState("");

  const parsed = parse(text);
  const hint = suggest(text);

  const effectiveDeclaration: Declaration | null = parsed ?? (text.length === 2 ? hint : null);
  // Every claim must meet or beat the last one — can't, bluff higher
  const isBelow =
    effectiveDeclaration != null && !isValidDeclaration(effectiveDeclaration, currentDeclaration);

  let hintText = "";
  let hintColor = C.fgMuted;

  if (text.length === 2) {
    if (parsed != null) {
      if (isBelow) {
        hintText = `Doesn't meet or beat ${formatDeclaration(currentDeclaration!)} — you must bluff.`;
        hintColor = C.warn;
      } else if (parsed === 21) {
        hintText = "MiA! — beats everything";
        hintColor = C.warn;
      } else if (parsed % 11 === 0) {
        hintText = "Doubles — beats any normal roll";
        hintColor = C.ok;
      } else {
        hintText = `${formatDeclaration(parsed)} — valid call`;
        hintColor = C.ok;
      }
    } else if (hint != null) {
      hintText = `Higher die first — did you mean ${formatDeclaration(hint)}?`;
      hintColor = C.warn;
    } else {
      hintText = "Not a real roll (try 63, 55, 21…)";
      hintColor = C.danger;
    }
  }

  const canDeclare = effectiveDeclaration != null && !isBelow && !disabled;

  function handlePress() {
    if (!canDeclare || effectiveDeclaration == null) return;
    onDeclare(effectiveDeclaration);
    setText("");
  }

  let borderColor = C.border;
  if (text.length === 2) {
    if (parsed != null) borderColor = isBelow ? C.warn : C.ok;
    else if (hint != null) borderColor = C.warn;
    else borderColor = C.danger;
  }

  let buttonLabel = "Type roll";
  if (effectiveDeclaration != null) {
    buttonLabel = isBelow ? "Claim higher" : `Declare ${formatDeclaration(effectiveDeclaration)}`;
  }

  return (
    <View style={{ alignItems: "center" }}>
      <Text style={{ fontFamily: MONO, fontSize: 9, letterSpacing: 2, color: C.fgFaint, textTransform: "uppercase", marginBottom: 6 }}>
        {currentDeclaration != null
          ? `Declare your roll — meet or beat ${formatDeclaration(currentDeclaration)}`
          : "Declare your roll"}
      </Text>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t.replace(/[^0-9]/g, "").slice(0, 2));
          }}
          keyboardType="numeric"
          maxLength={2}
          placeholder="—"
          placeholderTextColor={C.fgFaint}
          autoFocus
          style={{
            width: 58,
            backgroundColor: C.surface,
            borderWidth: 1.5,
            borderColor,
            borderRadius: 10,
            paddingVertical: 8,
            color: C.fg,
            fontFamily: DISPLAY,
            fontSize: 20,
            fontWeight: "700",
            textAlign: "center",
            letterSpacing: 2,
          }}
        />
        <TouchableOpacity
          onPress={handlePress}
          disabled={!canDeclare}
          style={{
            borderRadius: 10,
            paddingVertical: 11,
            paddingHorizontal: 16,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: canDeclare ? C.accent : C.surface,
          }}
        >
          <Text
            style={{
              fontFamily: DISPLAY,
              fontWeight: "700",
              fontSize: 13,
              color: canDeclare ? C.onAccent : C.fgFaint,
            }}
          >
            {buttonLabel}
          </Text>
        </TouchableOpacity>
      </View>
      {hintText !== "" && (
        <Text style={{ fontFamily: MONO, color: hintColor, fontSize: 11, marginTop: 6, textAlign: "center", paddingHorizontal: 16 }}>
          {hintText}
        </Text>
      )}
    </View>
  );
}
