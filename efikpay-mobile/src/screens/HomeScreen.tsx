import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Alert } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme/colors";
import { useAuth } from "../context/AuthContext";
import { formatNairaFromKobo } from "../utils/currency";
import { api } from "../services/api";

export const HomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { dashboard, refreshDashboard } = useAuth();
  const [hideBalance, setHideBalance] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const user = dashboard?.user;
  const wallet = dashboard?.wallet;
  const va = wallet?.virtualAccounts?.[0];
  const txs = dashboard?.transactions || [];

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshDashboard();
    setRefreshing(false);
  };

  const copyAccount = async () => {
    if (!va) return;
    await Clipboard.setStringAsync(va.accountNumber);
    Alert.alert("Copied", `Account number ${va.accountNumber} copied to clipboard.`);
  };

  const handleSandboxDeposit = async () => {
    try {
      await api.simulateInflow(10000);
      await refreshDashboard();
      Alert.alert("Inflow Received", "₦10,000.00 credited via partner virtual account rail.");
    } catch (err: any) {
      Alert.alert("Error", err.message);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hello, {user?.firstName || "User"}</Text>
          <Text style={styles.tierBadge}>
            {user?.accountType} • {user?.kycTier?.replace("_", " ")}
          </Text>
        </View>
        <TouchableOpacity onPress={() => navigation.navigate("Profile")}>
          <Ionicons name="person-circle-outline" size={34} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Balance Card */}
      <View style={styles.balanceCard}>
        <View style={styles.balTop}>
          <Text style={styles.balLabel}>Available Balance (NGN)</Text>
          <TouchableOpacity onPress={() => setHideBalance(!hideBalance)}>
            <Ionicons name={hideBalance ? "eye-off" : "eye"} size={20} color="#CBD5E1" />
          </TouchableOpacity>
        </View>
        <Text style={styles.balance}>
          {hideBalance ? "₦ ••••••••" : formatNairaFromKobo(wallet?.balanceKobo || "0")}
        </Text>

        {va && (
          <TouchableOpacity style={styles.vaBox} onPress={copyAccount}>
            <View>
              <Text style={styles.vaBank}>{va.partnerName}</Text>
              <Text style={styles.vaNum}>{va.accountNumber} • {va.accountName}</Text>
            </View>
            <Ionicons name="copy-outline" size={18} color="#fff" />
          </TouchableOpacity>
        )}
      </View>

      {/* Quick Actions */}
      <View style={styles.actionsRow}>
        <ActionBtn icon="send" label="Transfer" onPress={() => navigation.navigate("Transfer")} />
        <ActionBtn icon="receipt" label="Pay Bills" onPress={() => navigation.navigate("Bills")} />
        <ActionBtn icon="storefront" label="Merchant" onPress={() => navigation.navigate("Merchant")} />
        {process.env.NODE_ENV !== "production" && (
          <ActionBtn icon="add-circle" label="Fund (Demo)" onPress={handleSandboxDeposit} />
        )}
      </View>

      {/* Regulatory & Partner Transparency Notice */}
      <View style={styles.notice}>
        <Ionicons name="shield-checkmark-outline" size={18} color={colors.warningText} />
        <Text style={styles.noticeText}>
          {process.env.NODE_ENV === "production"
            ? "Payment services are unavailable until a licensed financial institution partner is configured. Do not use this app to move real funds."
            : "Sandbox only: payment rails and virtual accounts are simulated. No real funds are moved."}
        </Text>
      </View>

      {/* Recent Transactions */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Recent Activity</Text>
        <TouchableOpacity onPress={() => navigation.navigate("Transactions")}>
          <Text style={styles.seeAll}>See All</Text>
        </TouchableOpacity>
      </View>

      {txs.length === 0 ? (
        <Text style={styles.empty}>No transactions yet.</Text>
      ) : (
        txs.slice(0, 5).map((t: any) => {
          const isCredit = t.type === "CREDIT_INFLOW" || t.type === "MERCHANT_COLLECTION";
          return (
            <View key={t.id} style={styles.txRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.txTitle}>{t.narration}</Text>
                <Text style={styles.txSub}>{t.reference} • {t.status}</Text>
              </View>
              <Text style={[styles.txAmt, { color: isCredit ? colors.success : colors.danger }]}>
                {isCredit ? "+" : "-"}{formatNairaFromKobo(t.amountKobo)}
              </Text>
            </View>
          );
        })
      )}
    </ScrollView>
  );
};

const ActionBtn: React.FC<{ icon: any; label: string; onPress: () => void }> = ({ icon, label, onPress }) => (
  <TouchableOpacity style={styles.actionBtn} onPress={onPress}>
    <View style={styles.actionIcon}>
      <Ionicons name={icon} size={22} color={colors.primary} />
    </View>
    <Text style={styles.actionLabel}>{label}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  greeting: { fontSize: 20, fontWeight: "700", color: colors.text },
  tierBadge: { fontSize: 12, color: colors.muted, marginTop: 2 },
  balanceCard: { backgroundColor: colors.primary, borderRadius: 18, padding: 20, marginBottom: 18 },
  balTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  balLabel: { color: "#CBD5E1", fontSize: 13 },
  balance: { color: "#fff", fontSize: 30, fontWeight: "800", marginVertical: 10 },
  vaBox: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    padding: 12,
    borderRadius: 12,
    marginTop: 6
  },
  vaBank: { color: "#E2E8F0", fontSize: 11 },
  vaNum: { color: "#fff", fontWeight: "700", fontSize: 13, marginTop: 2 },
  actionsRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 18 },
  actionBtn: { alignItems: "center", width: "23%" },
  actionIcon: {
    backgroundColor: "#fff",
    width: 54,
    height: 54,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border
  },
  actionLabel: { fontSize: 12, fontWeight: "600", color: colors.text, marginTop: 6 },
  notice: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: colors.warningBg,
    padding: 12,
    borderRadius: 12,
    marginBottom: 18,
    alignItems: "center"
  },
  noticeText: { flex: 1, fontSize: 11, color: colors.warningText, lineHeight: 16 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  seeAll: { color: colors.primary, fontWeight: "600", fontSize: 13 },
  empty: { textAlign: "center", color: colors.muted, marginTop: 24 },
  txRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    padding: 14,
    borderRadius: 12,
    marginBottom: 8
  },
  txTitle: { fontWeight: "600", color: colors.text, fontSize: 14 },
  txSub: { fontSize: 11, color: colors.muted, marginTop: 2 },
  txAmt: { fontWeight: "700", fontSize: 14 }
});
