import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, StyleSheet, Alert, View, ActivityIndicator } from "react-native";
import { colors } from "../theme/colors";
import { api } from "../services/api";
import { createIdempotencyKey, formatNairaFromKobo } from "../utils/currency";
import { useAuth } from "../context/AuthContext";
import { PinModal } from "../components/PinModal";

export const TransferScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { dashboard, refreshDashboard } = useAuth();
  const [banks, setBanks] = useState<Array<{ code: string; name: string }>>([]);
  const [bankQuery, setBankQuery] = useState("");
  const [selectedBank, setSelectedBank] = useState<{ code: string; name: string } | null>(null);
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [amountNaira, setAmountNaira] = useState("");
  const [narration, setNarration] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const wallet = dashboard?.wallet;
  const availableKobo = Number(wallet?.balanceKobo || 0);
  const dailyLimitKobo = Number(wallet?.dailyLimitKobo || 0);
  const spentTodayKobo = Number(wallet?.spentTodayKobo || 0);
  const remainingTodayKobo = Math.max(dailyLimitKobo - spentTodayKobo, 0);

  useEffect(() => {
    api
      .getBanks()
      .then((r) => {
        setBanks(r.banks);
        setSelectedBank(r.banks[0] || null);
      })
      .catch((err: any) => Alert.alert("Banks Unavailable", err.message));
  }, []);

  const filteredBanks = useMemo(() => {
    const q = bankQuery.trim().toLowerCase();
    if (!q) return banks;
    return banks.filter((b) => b.name.toLowerCase().includes(q) || b.code.includes(q));
  }, [banks, bankQuery]);

  const verifyAccount = async (bankCode: string, acctNum: string) => {
    setLookingUp(true);
    setAccountName("");
    try {
      const res = await api.nameEnquiry(bankCode, acctNum);
      setAccountName(res.accountName);
    } catch (err: any) {
      Alert.alert("Enquiry Failed", err.message);
    } finally {
      setLookingUp(false);
    }
  };

  const handleSelectBank = (b: { code: string; name: string }) => {
    setSelectedBank(b);
    setAccountName("");
    if (accountNumber.length === 10) {
      void verifyAccount(b.code, accountNumber);
    }
  };

  const handleAccountChange = (val: string) => {
    const clean = val.replace(/\D/g, "").slice(0, 10);
    setAccountNumber(clean);
    setAccountName("");
    if (clean.length === 10 && selectedBank) {
      void verifyAccount(selectedBank.code, clean);
    }
  };

  const executeTransfer = async (pin: string) => {
    setPinOpen(false);
    if (!selectedBank) return;
    setBusy(true);
    try {
      const res = await api.transfer({
        idempotencyKey: createIdempotencyKey(),
        bankCode: selectedBank.code,
        bankName: selectedBank.name,
        accountNumber,
        accountName,
        amountNaira: Number(amountNaira),
        narration,
        pin
      });
      await refreshDashboard();
      const tx = res.transaction;
      if (tx.status === "SUCCESS") {
        Alert.alert(
          "Transfer Successful",
          `Ref: ${tx.reference}\nRecipient: ${accountName}\nAmount: ₦${Number(amountNaira).toLocaleString()}`
        );
        navigation.goBack();
      } else if (tx.status === "PENDING") {
        Alert.alert(
          "Transfer Processing",
          `Your transfer is being confirmed by the bank.\nRef: ${tx.reference}\nCheck status in Transactions before retrying.`
        );
        navigation.navigate("Transactions");
      } else {
        Alert.alert(
          "Transfer Failed & Reversed",
          `The transfer could not be completed and your wallet balance has been refunded.\nRef: ${tx.reference}`
        );
      }
    } catch (err: any) {
      Alert.alert("Transfer Failed", err.message);
    } finally {
      setBusy(false);
    }
  };

  const numericAmount = Number(amountNaira || 0);
  const canSubmit = Boolean(selectedBank && accountName && numericAmount >= 100 && !busy && !lookingUp);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={styles.summaryCard}>
        <Text style={styles.summaryText}>
          Available: <Text style={styles.summaryStrong}>{formatNairaFromKobo(availableKobo)}</Text>
        </Text>
        <Text style={styles.summaryText}>
          Remaining Daily Limit: <Text style={styles.summaryStrong}>{formatNairaFromKobo(remainingTodayKobo)}</Text>
        </Text>
      </View>

      <Text style={styles.label}>Search & Select Destination Bank</Text>
      <TextInput
        placeholder="Search bank (e.g. GTBank, OPay, Access, Kuda...)"
        value={bankQuery}
        onChangeText={setBankQuery}
        style={styles.input}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
        {filteredBanks.map((b) => (
          <TouchableOpacity
            key={b.code}
            onPress={() => handleSelectBank(b)}
            style={[styles.bankChip, selectedBank?.code === b.code && styles.bankChipActive]}
          >
            <Text style={[styles.bankText, selectedBank?.code === b.code && { color: "#fff" }]}>{b.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={styles.label}>10-Digit Account Number</Text>
      <TextInput
        keyboardType="number-pad"
        maxLength={10}
        placeholder="0123456789"
        value={accountNumber}
        onChangeText={handleAccountChange}
        style={styles.input}
      />

      {lookingUp && (
        <View style={styles.lookupRow}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.lookupText}>Verifying recipient account name...</Text>
        </View>
      )}

      {accountName ? (
        <View style={styles.verifiedBox}>
          <Text style={styles.verifiedText}>Account Name: {accountName}</Text>
          <Text style={styles.verifiedBank}>{selectedBank?.name} • {accountNumber}</Text>
        </View>
      ) : null}

      <Text style={styles.label}>Amount (₦) — min ₦100</Text>
      <TextInput
        keyboardType="numeric"
        placeholder="e.g. 5000"
        value={amountNaira}
        onChangeText={setAmountNaira}
        style={styles.input}
      />

      <Text style={styles.label}>Narration (Optional)</Text>
      <TextInput
        placeholder="What is this transfer for?"
        value={narration}
        onChangeText={setNarration}
        style={styles.input}
      />

      <Text style={styles.feeNote}>
        Transfer fee: ₦10.00
        {numericAmount > 0 ? ` • Total debit: ₦${(numericAmount + 10).toLocaleString()}` : ""}
      </Text>

      <TouchableOpacity
        style={[styles.btn, !canSubmit && { opacity: 0.5 }]}
        disabled={!canSubmit}
        onPress={() => setPinOpen(true)}
      >
        <Text style={styles.btnText}>{busy ? "Sending..." : "Send Money"}</Text>
      </TouchableOpacity>

      <PinModal
        visible={pinOpen}
        subtitle={`Confirm ₦${numericAmount.toLocaleString()} (+₦10 fee) to ${accountName}`}
        onCancel={() => setPinOpen(false)}
        onConfirm={executeTransfer}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  summaryCard: { backgroundColor: "#fff", padding: 12, borderRadius: 12, marginBottom: 14, borderWidth: 1, borderColor: colors.border },
  summaryText: { fontSize: 12, color: colors.muted, marginBottom: 2 },
  summaryStrong: { color: colors.text, fontWeight: "700" },
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 6 },
  bankChip: {
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 8,
    borderWidth: 1,
    borderColor: colors.border
  },
  bankChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  bankText: { fontSize: 12, fontWeight: "600", color: colors.text },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14
  },
  lookupRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  lookupText: { fontSize: 12, color: colors.muted },
  verifiedBox: { backgroundColor: "#DCFCE7", padding: 12, borderRadius: 10, marginBottom: 14 },
  verifiedText: { color: colors.success, fontWeight: "700", fontSize: 13 },
  verifiedBank: { color: colors.success, fontSize: 11, marginTop: 2 },
  feeNote: { fontSize: 12, color: colors.muted, marginBottom: 14 },
  btn: { backgroundColor: colors.primary, padding: 16, borderRadius: 12, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 }
});
