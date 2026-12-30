// src/screens/RegisterScreen.tsx
import React, { useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, StyleSheet, Alert, View } from "react-native";
import { colors } from "../theme/colors";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

export const RegisterScreen: React.FC = () => {
  const { signIn } = useAuth();
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    pin: "",
    accountType: "PERSONAL" as "PERSONAL" | "MERCHANT",
    businessName: ""
  });
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    try {
      setBusy(true);
      const res = await api.register(form);
      await signIn(res.token);
    } catch (err: any) {
      Alert.alert("Registration Error", err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Create EFIKPAY Account</Text>
      <View style={styles.segment}>
        {(["PERSONAL", "MERCHANT"] as const).map((type) => (
          <TouchableOpacity
            key={type}
            onPress={() => setForm({ ...form, accountType: type })}
            style={[styles.segBtn, form.accountType === type && styles.segActive]}
          >
            <Text style={[styles.segText, form.accountType === type && { color: "#fff" }]}>{type}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {form.accountType === "MERCHANT" && (
        <TextInput
          placeholder="Business / Merchant Name"
          value={form.businessName}
          onChangeText={(v) => setForm({ ...form, businessName: v })}
          style={styles.input}
        />
      )}
      <TextInput
        placeholder="First Name"
        value={form.firstName}
        onChangeText={(v) => setForm({ ...form, firstName: v })}
        style={styles.input}
      />
      <TextInput
        placeholder="Last Name"
        value={form.lastName}
        onChangeText={(v) => setForm({ ...form, lastName: v })}
        style={styles.input}
      />
      <TextInput
        placeholder="Email"
        autoCapitalize="none"
        keyboardType="email-address"
        value={form.email}
        onChangeText={(v) => setForm({ ...form, email: v })}
        style={styles.input}
      />
      <TextInput
        placeholder="Phone Number (e.g. 08012345678)"
        keyboardType="phone-pad"
        value={form.phone}
        onChangeText={(v) => setForm({ ...form, phone: v })}
        style={styles.input}
      />
      <TextInput
        placeholder="Password (min 8 chars)"
        secureTextEntry
        value={form.password}
        onChangeText={(v) => setForm({ ...form, password: v })}
        style={styles.input}
      />
      <TextInput
        placeholder="4-Digit Transaction PIN"
        keyboardType="number-pad"
        secureTextEntry
        maxLength={4}
        value={form.pin}
        onChangeText={(v) => setForm({ ...form, pin: v.replace(/\D/g, "") })}
        style={styles.input}
      />

      <TouchableOpacity style={styles.btn} onPress={handleSubmit} disabled={busy}>
        <Text style={styles.btnText}>{busy ? "Provisioning Account..." : "Open Account"}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 24, backgroundColor: colors.bg, flexGrow: 1, justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "800", color: colors.primary, marginBottom: 16 },
  segment: { flexDirection: "row", backgroundColor: "#E2E8F0", borderRadius: 10, padding: 4, marginBottom: 16 },
  segBtn: { flex: 1, padding: 10, borderRadius: 8, alignItems: "center" },
  segActive: { backgroundColor: colors.primary },
  segText: { fontWeight: "700", fontSize: 12, color: colors.text },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 13,
    marginBottom: 12
  },
  btn: { backgroundColor: colors.primary, padding: 16, borderRadius: 12, alignItems: "center", marginTop: 8 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 }
});
