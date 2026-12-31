// src/screens/MerchantScreen.tsx
import React, { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, StyleSheet, View, Alert } from "react-native";
import * as Clipboard from "expo-clipboard";
import { colors } from "../theme/colors";
import { api } from "../services/api";
import { formatNairaFromKobo } from "../utils/currency";

export const MerchantScreen: React.FC = () => {
  const [links, setLinks] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");

  const loadLinks = async () => {
    try {
      const res = await api.getMerchantLinks();
      setLinks(res.links || []);
    } catch (err: any) {
      Alert.alert("Merchant Links Unavailable", err.message);
    }
  };

  useEffect(() => {
    void loadLinks();
  }, []);

  const createLink = async () => {
    if (!title) return;
    try {
      await api.createMerchantLink(title, amount ? Number(amount) : undefined);
      setTitle("");
      setAmount("");
      await loadLinks();
      Alert.alert("Created", "Merchant payment collection link is ready.");
    } catch (err: any) {
      Alert.alert("Error", err.message);
    }
  };

  const copyLink = async (slug: string) => {
    await Clipboard.setStringAsync(`https://pay.efikpayventures.com/${slug}`);
    Alert.alert("Copied", "Payment collection URL copied.");
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Create Merchant Payment Link</Text>
        <TextInput
          placeholder="Invoice or Product Title (e.g. Order #1024)"
          value={title}
          onChangeText={setTitle}
          style={styles.input}
        />
        <TextInput
          placeholder="Fixed Amount in ₦ (optional)"
          keyboardType="numeric"
          value={amount}
          onChangeText={setAmount}
          style={styles.input}
        />
        <TouchableOpacity style={styles.btn} onPress={createLink}>
          <Text style={styles.btnText}>Generate Collection Link</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.heading}>Your Payment Links & Tracking</Text>
      {links.map((l) => (
        <TouchableOpacity key={l.id} style={styles.linkCard} onPress={() => copyLink(l.slug)}>
          <View style={{ flex: 1 }}>
            <Text style={styles.linkTitle}>{l.title}</Text>
            <Text style={styles.linkSub}>pay.efikpayventures.com/{l.slug}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.linkAmt}>
              {l.amountKobo ? formatNairaFromKobo(l.amountKobo) : "Open Amount"}
            </Text>
            <Text style={styles.linkSub}>{l.paymentsCount} payments</Text>
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 20 },
  title: { fontSize: 16, fontWeight: "700", color: colors.text, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12, marginBottom: 10 },
  btn: { backgroundColor: colors.primary, padding: 14, borderRadius: 10, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700" },
  heading: { fontSize: 16, fontWeight: "700", color: colors.text, marginBottom: 10 },
  linkCard: {
    flexDirection: "row",
    backgroundColor: "#fff",
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
    alignItems: "center"
  },
  linkTitle: { fontWeight: "700", color: colors.text },
  linkSub: { fontSize: 11, color: colors.muted, marginTop: 2 },
  linkAmt: { fontWeight: "700", color: colors.primary }
});
