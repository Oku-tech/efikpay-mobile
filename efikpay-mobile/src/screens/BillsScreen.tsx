// src/screens/BillsScreen.tsx
import React, { useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, StyleSheet, Alert, View } from "react-native";
import { colors } from "../theme/colors";
import { api } from "../services/api";
import { createIdempotencyKey } from "../utils/currency";
import { useAuth } from "../context/AuthContext";
import { PinModal } from "../components/PinModal";

const CATEGORIES = ["AIRTIME", "DATA", "ELECTRICITY", "CABLE"] as const;
const PROVIDERS: Record<string, string[]> = {
  AIRTIME: ["MTN", "Airtel", "Glo", "9mobile"],
  DATA: ["MTN Data", "Airtel Data", "Glo Data"],
  ELECTRICITY: ["IKEDC", "EKEDC", "AEDC", "IBEDC"],
  CABLE: ["DStv", "GOtv", "Startimes"]
};

export const BillsScreen: React.FC = () => {
  const { refreshDashboard } = useAuth();
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("AIRTIME");
  const [provider, setProvider] = useState("MTN");
  const [customerId, setCustomerId] = useState("");
  const [amountNaira, setAmountNaira] = useState("");
  const [pinOpen, setPinOpen] = useState(false);

  const selectCategory = (c: (typeof CATEGORIES)[number]) => {
    setCategory(c);
    setProvider(PROVIDERS[c][0]);
  };

  const handlePay = async (pin: string) => {
    setPinOpen(false);
    try {
      const res = await api.payBill({
        idempotencyKey: createIdempotencyKey(),
        category,
        provider,
        customerId,
        amountNaira: Number(amountNaira),
        pin
      });
      await refreshDashboard();
      Alert.alert("Bill Payment Successful", `Reference: ${res.transaction.reference}`);
      setCustomerId("");
      setAmountNaira("");
    } catch (err: any) {
      Alert.alert("Payment Failed", err.message);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.label}>Category</Text>
      <View style={styles.row}>
        {CATEGORIES.map((c) => (
          <TouchableOpacity
            key={c}
            onPress={() => selectCategory(c)}
            style={[styles.chip, category === c && styles.chipActive]}
          >
            <Text style={[styles.chipText, category === c && { color: "#fff" }]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Provider</Text>
      <View style={styles.row}>
        {PROVIDERS[category].map((p) => (
          <TouchableOpacity
            key={p}
            onPress={() => setProvider(p)}
            style={[styles.chip, provider === p && styles.chipActive]}
          >
            <Text style={[styles.chipText, provider === p && { color: "#fff" }]}>{p}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>
        {category === "AIRTIME" || category === "DATA" ? "Phone Number" : "Meter / Smartcard Number"}
      </Text>
      <TextInput
        keyboardType="number-pad"
        placeholder="Enter customer ID"
        value={customerId}
        onChangeText={setCustomerId}
        style={styles.input}
      />

      <Text style={styles.label}>Amount (₦)</Text>
      <TextInput
        keyboardType="numeric"
        placeholder="e.g. 1000"
        value={amountNaira}
        onChangeText={setAmountNaira}
        style={styles.input}
      />

      <TouchableOpacity
        style={[styles.btn, (!customerId || !amountNaira) && { opacity: 0.5 }]}
        disabled={!customerId || !amountNaira}
        onPress={() => setPinOpen(true)}
      >
        <Text style={styles.btnText}>Pay {provider}</Text>
      </TouchableOpacity>

      <PinModal visible={pinOpen} onCancel={() => setPinOpen(false)} onConfirm={handlePay} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  chip: {
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: "600", color: colors.text },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14
  },
  btn: { backgroundColor: colors.primary, padding: 16, borderRadius: 12, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 }
});
