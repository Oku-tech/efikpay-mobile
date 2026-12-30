import React, { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, StyleSheet, Alert, View } from "react-native";
import { colors } from "../theme/colors";
import { api } from "../services/api";
import { createIdempotencyKey } from "../utils/currency";
import { useAuth } from "../context/AuthContext";
import { PinModal } from "../components/PinModal";

export const TransferScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { refreshDashboard } = useAuth();
  const [banks, setBanks] = useState<Array<{ code: string; name: string }>>([]);
  const [selectedBank, setSelectedBank] = useState<{ code: string; name: string } | null>(null);
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [amountNaira, setAmountNaira] = useState("");
  const [narration, setNarration] = useState("");
  const [pinOpen, setPinOpen] = useState(false);

  useEffect(() => {
    api.getBanks().then((r) => {
      setBanks(r.banks);
      setSelectedBank(r.banks[0] || null);
    });
  }, []);

  const handleAccountChange = async (val: string) => {
    const clean = val.replace(/\D/g, "").slice(0, 10);
    setAccountNumber(clean);
    setAccountName("");
    if (clean.length === 10 && selectedBank) {
      try {
        const res = await api.nameEnquiry(selectedBank.code, clean);
        setAccountName(res.accountName);
      } catch (err: any) {
        Alert.alert("Enquiry Failed", err.message);
      }
    }
  };

  const executeTransfer = async (pin: string) => {
    setPinOpen(false);
    try {
      const res = await api.transfer({
        idempotencyKey: createIdempotencyKey(),
        bankCode: selectedBank?.code,
        bankName: selectedBank?.name,
        accountNumber,
        accountName,
        amountNaira: Number(amountNaira),
        narration,
        pin
      });
      await refreshDashboard();
      Alert.alert(
        "Transfer Successful",
        `Ref: ${res.transaction.reference}\nRecipient: ${accountName}\nAmount: ₦${Number(amountNaira).toLocaleString()}`
      );
      navigation.goBack();
    } catch (err: any) {
      Alert.alert("Transfer Failed", err.message);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.label}>Select Destination Bank</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
        {banks.map((b) => (
          <TouchableOpacity
            key={b.code}
            onPress={() => setSelectedBank(b)}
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

      {accountName ? (
        <View style={styles.verifiedBox}>
          <Text style={styles.verifiedText}>Account Name: {accountName}</Text>
        </View>
      ) : null}

      <Text style={styles.label}>Amount (₦)</Text>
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

      <Text style={styles.feeNote}>Partner rail fee: ₦10.00</Text>

      <TouchableOpacity
        style={[styles.btn, (!accountName || !amountNaira) && { opacity: 0.5 }]}
        disabled={!accountName || !amountNaira}
        onPress={() => setPinOpen(true)}
      >
        <Text style={styles.btnText}>Send Money</Text>
      </TouchableOpacity>

      <PinModal
        visible={pinOpen}
        subtitle={`Confirm ₦${Number(amountNaira || 0).toLocaleString()} transfer to ${accountName}`}
        onCancel={() => setPinOpen(false)}
        onConfirm={executeTransfer}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 16 },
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
  verifiedBox: { backgroundColor: "#DCFCE7", padding: 10, borderRadius: 10, marginBottom: 14 },
  verifiedText: { color: colors.success, fontWeight: "700", fontSize: 13 },
  feeNote: { fontSize: 12, color: colors.muted, marginBottom: 14 },
  btn: { backgroundColor: colors.primary, padding: 16, borderRadius: 12, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 }
});
