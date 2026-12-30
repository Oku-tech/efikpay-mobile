// src/screens/ProfileKycScreen.tsx
import React, { useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, StyleSheet, View, Alert } from "react-native";
import { colors } from "../theme/colors";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { formatNairaFromKobo } from "../utils/currency";

export const ProfileKycScreen: React.FC = () => {
  const { dashboard, refreshDashboard, signOut } = useAuth();
  const [bvn, setBvn] = useState("");
  const [nin, setNin] = useState("");

  const user = dashboard?.user;
  const wallet = dashboard?.wallet;

  const submitKyc = async () => {
    try {
      await api.upgradeKyc({ bvn: bvn || undefined, nin: nin || undefined });
      await refreshDashboard();
      Alert.alert("KYC Updated", "Your tier and daily transaction limit have been updated.");
      setBvn("");
      setNin("");
    } catch (err: any) {
      Alert.alert("Verification Failed", err.message);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.name}>{user?.firstName} {user?.lastName}</Text>
        <Text style={styles.meta}>{user?.email}</Text>
        <Text style={styles.meta}>Current Tier: {user?.kycTier}</Text>
        <Text style={styles.meta}>
          Daily Transfer Limit: {formatNairaFromKobo(wallet?.dailyLimitKobo || "0")}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Upgrade KYC Verification</Text>
        <TextInput
          placeholder="11-digit BVN"
          keyboardType="number-pad"
          maxLength={11}
          value={bvn}
          onChangeText={setBvn}
          style={styles.input}
        />
        <TextInput
          placeholder="11-digit NIN"
          keyboardType="number-pad"
          maxLength={11}
          value={nin}
          onChangeText={setNin}
          style={styles.input}
        />
        <TouchableOpacity style={styles.btn} onPress={submitKyc}>
          <Text style={styles.btnText}>Verify & Upgrade Tier</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={signOut}>
        <Text style={{ color: colors.danger, fontWeight: "700" }}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  card: { backgroundColor: "#fff", padding: 16, borderRadius: 14, marginBottom: 16 },
  name: { fontSize: 18, fontWeight: "800", color: colors.text },
  meta: { fontSize: 13, color: colors.muted, marginTop: 4 },
  title: { fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, marginBottom: 10 },
  btn: { backgroundColor: colors.primary, padding: 14, borderRadius: 10, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700" },
  logoutBtn: { padding: 16, borderRadius: 12, backgroundColor: "#FEE2E2", alignItems: "center" }
});
