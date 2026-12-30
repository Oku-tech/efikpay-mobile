import React, { useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import { colors } from "../theme/colors";

interface Props {
  visible: boolean;
  title?: string;
  subtitle?: string;
  onCancel: () => void;
  onConfirm: (pin: string) => void;
}

export const PinModal: React.FC<Props> = ({
  visible,
  title = "Authorize Transaction",
  subtitle = "Enter your 4-digit EFIKPAY transaction PIN",
  onCancel,
  onConfirm
}) => {
  const [pin, setPin] = useState("");

  const handleConfirm = () => {
    if (pin.length === 4) {
      const entered = pin;
      setPin("");
      onConfirm(entered);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.box}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.sub}>{subtitle}</Text>
          <TextInput
            value={pin}
            onChangeText={(t) => setPin(t.replace(/\D/g, "").slice(0, 4))}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
            placeholder="••••"
            style={styles.input}
            autoFocus
          />
          <View style={styles.row}>
            <TouchableOpacity
              onPress={() => {
                setPin("");
                onCancel();
              }}
              style={[styles.btn, styles.cancel]}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleConfirm}
              disabled={pin.length !== 4}
              style={[styles.btn, styles.confirm, pin.length !== 4 && { opacity: 0.5 }]}
            >
              <Text style={styles.confirmText}>Confirm</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 24 },
  box: { backgroundColor: colors.card, borderRadius: 16, padding: 20 },
  title: { fontSize: 18, fontWeight: "700", color: colors.text, textAlign: "center" },
  sub: { fontSize: 13, color: colors.muted, textAlign: "center", marginTop: 6, marginBottom: 16 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 24,
    letterSpacing: 14,
    textAlign: "center",
    marginBottom: 16
  },
  row: { flexDirection: "row", gap: 12 },
  btn: { flex: 1, padding: 14, borderRadius: 10, alignItems: "center" },
  cancel: { backgroundColor: colors.bg },
  confirm: { backgroundColor: colors.primary },
  cancelText: { color: colors.text, fontWeight: "600" },
  confirmText: { color: "#fff", fontWeight: "700" }
});
