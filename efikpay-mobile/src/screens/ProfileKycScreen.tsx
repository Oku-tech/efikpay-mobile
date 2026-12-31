// src/screens/ProfileKycScreen.tsx
import React, { useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, StyleSheet, View, Alert } from "react-native";
import * as Clipboard from "expo-clipboard";
import { colors } from "../theme/colors";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { formatNairaFromKobo } from "../utils/currency";

export const ProfileKycScreen: React.FC = () => {
  const { dashboard, refreshDashboard, signOut } = useAuth();
  const [middleName, setMiddleName] = useState("");
  const [bvn, setBvn] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<"1" | "2">("1");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);

  const user = dashboard?.user;
  const wallet = dashboard?.wallet;
  const va = wallet?.virtualAccounts?.[0];
  const isMerchant = user?.accountType === "MERCHANT" && Boolean(user?.businessName);

  const copyAccount = async () => {
    if (!va) return;
    await Clipboard.setStringAsync(va.accountNumber);
    Alert.alert("Copied", `Account number ${va.accountNumber} copied.`);
  };

  const activateAccount = async () => {
    try {
      setBusy(true);
      const res = await api.createVirtualAccount({
        middleName: middleName.trim() || undefined,
        bvn: bvn.trim() || undefined,
        dob: dob.trim() || undefined,
        gender,
        address: address.trim() || undefined
      });
      await refreshDashboard();
      Alert.alert(
        "Bank Account Ready",
        `Account: ${res.virtualAccount.accountNumber}\nBank: ${res.virtualAccount.partnerName}\nName: ${res.virtualAccount.accountName}`
      );
      setBvn("");
    } catch (err: any) {
      Alert.alert("Activation Failed", err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={styles.card}>
        <Text style={styles.name}>{user?.firstName} {user?.lastName}</Text>
        <Text style={styles.meta}>{user?.email} • {user?.phone || ""}</Text>
        <Text style={styles.meta}>
          Account Type: {user?.accountType} • Tier: {(user?.kycTier || "TIER_1").replace("_", " ")}
        </Text>
        <Text style={styles.meta}>
          BVN Status: {user?.bvnVerified ? "Verified ✓" : "Not verified"}
        </Text>
        <Text style={styles.meta}>
          Daily Payout Limit: {formatNairaFromKobo(wallet?.dailyLimitKobo || "0")}
        </Text>
      </View>

      {va ? (
        <TouchableOpacity style={styles.vaCard} onPress={copyAccount}>
          <Text style={styles.vaTitle}>Dedicated Virtual Bank Account (Tap to Copy)</Text>
          <Text style={styles.vaNum}>{va.accountNumber}</Text>
          <Text style={styles.vaMeta}>{va.partnerName} • {va.accountName}</Text>
          <Text style={styles.vaHint}>
            Transfer NGN from any Nigerian bank to this account number to fund your EFIKPAY wallet instantly.
          </Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.card}>
          <Text style={styles.title}>Activate Real Bank Account & Verify BVN</Text>
          <Text style={styles.helper}>
            Details must match your BVN records so Squad (GTCO) can issue your dedicated Nigerian bank account number and upgrade your limit to Tier 2 (₦200,000/day).
          </Text>
          <TextInput
            placeholder="11-digit BVN"
            keyboardType="number-pad"
            maxLength={11}
            value={bvn}
            onChangeText={(v) => setBvn(v.replace(/\D/g, ""))}
            style={styles.input}
          />
          {!isMerchant && (
            <>
              <TextInput
                placeholder="Middle Name (as on BVN)"
                value={middleName}
                onChangeText={setMiddleName}
                style={styles.input}
              />
              <TextInput
                placeholder="Date of Birth (MM/DD/YYYY)"
                value={dob}
                onChangeText={setDob}
                style={styles.input}
              />
              <View style={styles.segment}>
                {([
                  { label: "Male", value: "1" },
                  { label: "Female", value: "2" }
                ] as const).map((g) => (
                  <TouchableOpacity
                    key={g.value}
                    onPress={() => setGender(g.value)}
                    style={[styles.segBtn, gender === g.value && styles.segActive]}
                  >
                    <Text style={[styles.segText, gender === g.value && { color: "#fff" }]}>{g.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                placeholder="Residential Address"
                value={address}
                onChangeText={setAddress}
                style={styles.input}
              />
            </>
          )}
          <TouchableOpacity style={[styles.btn, busy && { opacity: 0.6 }]} onPress={activateAccount} disabled={busy}>
            <Text style={styles.btnText}>{busy ? "Creating Account..." : "Verify BVN & Open Bank Account"}</Text>
          </TouchableOpacity>
        </View>
      )}

      <TouchableOpacity style={styles.logoutBtn} onPress={signOut}>
        <Text style={{ color: colors.danger, fontWeight: "700" }}>Sign Out</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  card: { backgroundColor: "#fff", padding: 16, borderRadius: 14, marginBottom: 16 },
  vaCard: { backgroundColor: colors.primary, padding: 18, borderRadius: 14, marginBottom: 16 },
  vaTitle: { color: "#CBD5E1", fontSize: 11, fontWeight: "600" },
  vaNum: { color: "#fff", fontSize: 28, fontWeight: "800", marginVertical: 6, letterSpacing: 1 },
  vaMeta: { color: "#E2E8F0", fontSize: 13, fontWeight: "600" },
  vaHint: { color: "#CBD5E1", fontSize: 11, marginTop: 8, lineHeight: 16 },
  name: { fontSize: 18, fontWeight: "800", color: colors.text },
  meta: { fontSize: 13, color: colors.muted, marginTop: 4 },
  title: { fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: 6 },
  helper: { fontSize: 12, color: colors.muted, marginBottom: 12, lineHeight: 17 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, marginBottom: 10 },
  segment: { flexDirection: "row", backgroundColor: "#E2E8F0", borderRadius: 10, padding: 4, marginBottom: 10 },
  segBtn: { flex: 1, padding: 10, borderRadius: 8, alignItems: "center" },
  segActive: { backgroundColor: colors.primary },
  segText: { fontWeight: "700", fontSize: 12, color: colors.text },
  btn: { backgroundColor: colors.primary, padding: 14, borderRadius: 10, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700" },
  logoutBtn: { padding: 16, borderRadius: 12, backgroundColor: "#FEE2E2", alignItems: "center" }
});
