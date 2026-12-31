// src/screens/TransactionsScreen.tsx
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, FlatList, StyleSheet, TouchableOpacity, Modal, RefreshControl, Alert } from "react-native";
import * as Clipboard from "expo-clipboard";
import { colors } from "../theme/colors";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { formatNairaFromKobo } from "../utils/currency";

export const TransactionsScreen: React.FC = () => {
  const { dashboard, refreshDashboard } = useAuth();
  const [txs, setTxs] = useState<any[]>(dashboard?.transactions || []);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [checking, setChecking] = useState(false);

  const loadTransactions = useCallback(async () => {
    try {
      const res = await api.getTransactions(50);
      setTxs(res.transactions || []);
    } catch {
      setTxs(dashboard?.transactions || []);
    }
  }, [dashboard?.transactions]);

  useEffect(() => {
    void loadTransactions();
  }, [dashboard?.transactions?.length]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshDashboard(), loadTransactions()]);
    setRefreshing(false);
  };

  const handleCheckStatus = async () => {
    if (!selected) return;
    setChecking(true);
    try {
      const res = await api.requeryTransaction(selected.id);
      setSelected(res.transaction);
      await Promise.all([refreshDashboard(), loadTransactions()]);
      Alert.alert("Status Updated", `Current status: ${res.transaction.status}`);
    } catch (err: any) {
      Alert.alert("Status Check Failed", err.message);
    } finally {
      setChecking(false);
    }
  };

  const copyToken = async (token: string) => {
    await Clipboard.setStringAsync(token);
    Alert.alert("Copied", "Electricity meter token copied to clipboard.");
  };

  const statusColor = (status: string) => {
    if (status === "SUCCESS") return colors.success;
    if (status === "REVERSED" || status === "FAILED") return colors.danger;
    return "#B45309";
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={txs}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={<Text style={styles.empty}>No transactions recorded.</Text>}
        renderItem={({ item }) => {
          const isCredit = item.type === "CREDIT_INFLOW" || item.type === "MERCHANT_COLLECTION";
          return (
            <TouchableOpacity style={styles.row} onPress={() => setSelected(item)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.narration}</Text>
                <Text style={styles.sub}>
                  {new Date(item.createdAt).toLocaleString()} •{" "}
                  <Text style={{ color: statusColor(item.status), fontWeight: "700" }}>{item.status}</Text>
                </Text>
              </View>
              <Text style={[styles.amt, { color: isCredit ? colors.success : colors.danger }]}>
                {isCredit ? "+" : "-"}{formatNairaFromKobo(item.amountKobo)}
              </Text>
            </TouchableOpacity>
          );
        }}
      />

      <Modal visible={Boolean(selected)} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.receipt}>
            <Text style={styles.rBrand}>EFIKPAY VENTURES RECEIPT</Text>
            <Text style={styles.rAmt}>{selected && formatNairaFromKobo(selected.amountKobo)}</Text>
            <Text style={[styles.rLine, { color: selected ? statusColor(selected.status) : colors.text, fontWeight: "700" }]}>
              Status: {selected?.status}
            </Text>
            <Text style={styles.rLine}>Type: {selected?.type?.replace(/_/g, " ")}</Text>
            <Text style={styles.rLine}>Fee: {selected ? formatNairaFromKobo(selected.feeKobo || "0") : "₦0.00"}</Text>
            <Text style={styles.rLine}>Reference: {selected?.reference}</Text>
            <Text style={styles.rLine}>Counterparty: {selected?.counterpartyName || "N/A"}</Text>
            <Text style={styles.rLine}>Bank / Provider: {selected?.counterpartyBank || "EFIKPAY Wallet"}</Text>
            <Text style={styles.rLine}>Account / ID: {selected?.counterpartyAcct || "N/A"}</Text>
            <Text style={styles.rLine}>Narration: {selected?.narration}</Text>

            {selected?.metadata?.token ? (
              <TouchableOpacity
                style={styles.tokenBox}
                onPress={() => copyToken(String(selected.metadata.token))}
              >
                <Text style={styles.tokenLabel}>Electricity Token (Tap to Copy)</Text>
                <Text style={styles.tokenValue}>{selected.metadata.token}</Text>
                {selected.metadata?.totalUnits ? (
                  <Text style={styles.tokenSub}>Units: {selected.metadata.totalUnits}</Text>
                ) : null}
              </TouchableOpacity>
            ) : null}

            {selected?.metadata?.holdReason ? (
              <Text style={styles.holdNote}>Hold Reason: {selected.metadata.holdReason}</Text>
            ) : null}

            {selected?.metadata?.reversalReason ? (
              <Text style={styles.reversalNote}>Reversal Reason: {selected.metadata.reversalReason}</Text>
            ) : null}

            {selected?.status === "PENDING" && (
              <TouchableOpacity
                style={[styles.checkBtn, checking && { opacity: 0.6 }]}
                disabled={checking}
                onPress={handleCheckStatus}
              >
                <Text style={{ color: colors.primary, fontWeight: "700" }}>
                  {checking ? "Checking with Squad..." : "Check Transaction Status"}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={styles.closeBtn} onPress={() => setSelected(null)}>
              <Text style={{ color: "#fff", fontWeight: "700" }}>Close Receipt</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  empty: { textAlign: "center", color: colors.muted, marginTop: 40 },
  row: {
    flexDirection: "row",
    backgroundColor: "#fff",
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    alignItems: "center"
  },
  title: { fontWeight: "600", color: colors.text },
  sub: { fontSize: 11, color: colors.muted, marginTop: 3 },
  amt: { fontWeight: "700" },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  receipt: { backgroundColor: "#fff", padding: 24, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  rBrand: { fontWeight: "800", color: colors.primary, textAlign: "center", marginBottom: 8 },
  rAmt: { fontSize: 28, fontWeight: "800", textAlign: "center", color: colors.text, marginBottom: 14 },
  rLine: { fontSize: 13, color: colors.text, marginBottom: 6 },
  tokenBox: { backgroundColor: "#DCFCE7", padding: 12, borderRadius: 10, marginVertical: 10, alignItems: "center" },
  tokenLabel: { fontSize: 11, color: colors.success, fontWeight: "600" },
  tokenValue: { fontSize: 18, color: colors.success, fontWeight: "800", marginTop: 4, letterSpacing: 1 },
  tokenSub: { fontSize: 11, color: colors.success, marginTop: 2 },
  holdNote: { fontSize: 12, color: "#B45309", backgroundColor: "#FEF3C7", padding: 10, borderRadius: 8, marginTop: 8 },
  reversalNote: { fontSize: 12, color: colors.danger, backgroundColor: "#FEE2E2", padding: 10, borderRadius: 8, marginTop: 8 },
  checkBtn: { backgroundColor: "#E0E7FF", padding: 14, borderRadius: 12, alignItems: "center", marginTop: 12 },
  closeBtn: { backgroundColor: colors.primary, padding: 14, borderRadius: 12, alignItems: "center", marginTop: 10 }
});
