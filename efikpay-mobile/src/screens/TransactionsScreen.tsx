// src/screens/TransactionsScreen.tsx
import React, { useState } from "react";
import { View, Text, FlatList, StyleSheet, TouchableOpacity, Modal } from "react-native";
import { colors } from "../theme/colors";
import { useAuth } from "../context/AuthContext";
import { formatNairaFromKobo } from "../utils/currency";

export const TransactionsScreen: React.FC = () => {
  const { dashboard } = useAuth();
  const [selected, setSelected] = useState<any>(null);
  const txs = dashboard?.transactions || [];

  return (
    <View style={styles.container}>
      <FlatList
        data={txs}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={<Text style={styles.empty}>No transactions recorded.</Text>}
        renderItem={({ item }) => {
          const isCredit = item.type === "CREDIT_INFLOW" || item.type === "MERCHANT_COLLECTION";
          return (
            <TouchableOpacity style={styles.row} onPress={() => setSelected(item)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.narration}</Text>
                <Text style={styles.sub}>{new Date(item.createdAt).toLocaleString()} • {item.status}</Text>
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
            <Text style={styles.rLine}>Status: {selected?.status}</Text>
            <Text style={styles.rLine}>Reference: {selected?.reference}</Text>
            <Text style={styles.rLine}>Counterparty: {selected?.counterpartyName || "N/A"}</Text>
            <Text style={styles.rLine}>Bank: {selected?.counterpartyBank || "EFIKPAY Wallet"}</Text>
            <Text style={styles.rLine}>Narration: {selected?.narration}</Text>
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
  rAmt: { fontSize: 28, fontWeight: "800", textAlign: "center", color: colors.text, marginBottom: 16 },
  rLine: { fontSize: 13, color: colors.text, marginBottom: 8 },
  closeBtn: { backgroundColor: colors.primary, padding: 14, borderRadius: 12, alignItems: "center", marginTop: 12 }
});
