// src/screens/LoginScreen.tsx
import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from "react-native";
import { colors } from "../theme/colors";
import { api } from "../services/api";
import { useAuth } from "../context/AuthContext";

export const LoginScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const handleLogin = async () => {
    try {
      setBusy(true);
      const res = await api.login(email.trim(), password);
      await signIn(res.token);
    } catch (err: any) {
      Alert.alert("Login Failed", err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.brand}>EFIKPAY VENTURES</Text>
      <Text style={styles.subtitle}>Digital Payments & Financial Management</Text>

      <TextInput
        placeholder="Email address"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={styles.input}
      />
      <TextInput
        placeholder="Password"
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        style={styles.input}
      />

      <TouchableOpacity style={styles.btn} onPress={handleLogin} disabled={busy}>
        <Text style={styles.btnText}>{busy ? "Signing in..." : "Sign In"}</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate("Register")} style={styles.link}>
        <Text style={styles.linkText}>New to EFIKPAY? Create an account</Text>
      </TouchableOpacity>

      <Text style={styles.disclaimer}>
        Payment rails are operated in integration with licensed financial institution partners.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, justifyContent: "center", padding: 24 },
  brand: { fontSize: 28, fontWeight: "800", color: colors.primary, textAlign: "center" },
  subtitle: { fontSize: 13, color: colors.muted, textAlign: "center", marginBottom: 32, marginTop: 4 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14
  },
  btn: { backgroundColor: colors.primary, padding: 16, borderRadius: 12, alignItems: "center", marginTop: 6 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  link: { marginTop: 18, alignItems: "center" },
  linkText: { color: colors.primary, fontWeight: "600" },
  disclaimer: { fontSize: 11, color: colors.muted, textAlign: "center", marginTop: 32 }
});
