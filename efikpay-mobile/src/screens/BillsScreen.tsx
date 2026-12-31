// src/screens/BillsScreen.tsx
import React, { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, TouchableOpacity, StyleSheet, Alert, View, ActivityIndicator } from "react-native";
import * as Clipboard from "expo-clipboard";
import { colors } from "../theme/colors";
import { api } from "../services/api";
import { createIdempotencyKey } from "../utils/currency";
import { useAuth } from "../context/AuthContext";
import { PinModal } from "../components/PinModal";

const CATEGORIES = ["AIRTIME", "DATA", "ELECTRICITY", "CABLE", "BETTING"] as const;
type Category = (typeof CATEGORIES)[number];

const DEFAULT_PROVIDERS: Record<Category, Array<{ code: string; name: string }>> = {
  AIRTIME: [
    { code: "MTN", name: "MTN" },
    { code: "AIRTEL", name: "Airtel" },
    { code: "GLO", name: "Glo" },
    { code: "9MOBILE", name: "9mobile" }
  ],
  DATA: [
    { code: "MTN", name: "MTN Data" },
    { code: "AIRTEL", name: "Airtel Data" },
    { code: "GLO", name: "Glo Data" },
    { code: "9MOBILE", name: "9mobile Data" }
  ],
  ELECTRICITY: [
    { code: "IE", name: "Ikeja Electric (IE)" },
    { code: "EKEDC", name: "Eko Electric (EKEDC)" },
    { code: "AEDC", name: "Abuja Electric (AEDC)" },
    { code: "IBEDC", name: "Ibadan Electric (IBEDC)" },
    { code: "PHED", name: "Port Harcourt (PHED)" },
    { code: "EEDC", name: "Enugu Electric (EEDC)" },
    { code: "BEDC", name: "Benin Electric (BEDC)" },
    { code: "KEDCO", name: "Kano Electric (KEDCO)" },
    { code: "KAEDC", name: "Kaduna Electric (KAEDC)" },
    { code: "JED", name: "Jos Electric (JED)" },
    { code: "YEDC", name: "Yola Electric (YEDC)" },
    { code: "APLE", name: "Aba Power (APLE)" }
  ],
  CABLE: [
    { code: "DSTV", name: "DStv" },
    { code: "GOTV", name: "GOtv" },
    { code: "STARTIMES", name: "Startimes" }
  ],
  BETTING: [
    { code: "BETKING", name: "BetKing" }
  ]
};

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000, 5000];

export const BillsScreen: React.FC<{ route?: any }> = ({ route }) => {
  const { refreshDashboard } = useAuth();
  const [catalog, setCatalog] = useState<Record<string, Array<{ code: string; name: string }>>>(DEFAULT_PROVIDERS);
  const [category, setCategory] = useState<Category>("AIRTIME");
  const [provider, setProvider] = useState("MTN");
  const [meterType, setMeterType] = useState<"prepaid" | "postpaid">("prepaid");
  const [customerId, setCustomerId] = useState("");
  const [amountNaira, setAmountNaira] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // Dynamic data bundles / cable bouquets
  const [bundles, setBundles] = useState<Array<any>>([]);
  const [selectedBundle, setSelectedBundle] = useState<any>(null);
  const [products, setProducts] = useState<Array<any>>([]);
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [loadingOptions, setLoadingOptions] = useState(false);

  // Lookup state (Electricity, Cable, Betting)
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupResult, setLookupResult] = useState<any>(null);

  const needsLookup = category === "ELECTRICITY" || category === "CABLE" || category === "BETTING";

  useEffect(() => {
    api
      .getBillCatalog()
      .then((res) => {
        if (res.catalog) setCatalog(res.catalog);
      })
      .catch(() => {
        // Keep defaults if offline briefly
      });
  }, []);

  useEffect(() => {
    const initialCat = route?.params?.initialCategory as Category | undefined;
    if (initialCat && CATEGORIES.includes(initialCat)) {
      selectCategory(initialCat);
    }
  }, [route?.params?.initialCategory]);

  useEffect(() => {
    setLookupResult(null);
    setSelectedBundle(null);
    setSelectedProduct(null);
    setBundles([]);
    setProducts([]);

    if (category === "DATA") {
      setLoadingOptions(true);
      api
        .getDataBundles(provider)
        .then((res) => setBundles(res.bundles || []))
        .catch((err: any) => Alert.alert("Bundles Unavailable", err.message))
        .finally(() => setLoadingOptions(false));
    } else if (category === "CABLE") {
      setLoadingOptions(true);
      api
        .getBillProducts("CABLE", provider)
        .then((res) => setProducts(res.products || []))
        .catch((err: any) => Alert.alert("Packages Unavailable", err.message))
        .finally(() => setLoadingOptions(false));
    }
  }, [category, provider]);

  const selectCategory = (c: Category) => {
    setCategory(c);
    const list = catalog[c] || DEFAULT_PROVIDERS[c];
    setProvider(list[0]?.code || "");
    setCustomerId("");
    setAmountNaira("");
    setLookupResult(null);
    setSelectedBundle(null);
    setSelectedProduct(null);
  };

  const resetLookup = () => {
    if (lookupResult) setLookupResult(null);
  };

  const handleLookup = async () => {
    if (!needsLookup || !customerId.trim()) return;
    setLookingUp(true);
    setLookupResult(null);
    try {
      const res = await api.lookupBill({
        service: category as "CABLE" | "ELECTRICITY" | "BETTING",
        provider,
        customerIdentifier: customerId.trim(),
        ...(category === "ELECTRICITY" ? { meterType } : {})
      });
      setLookupResult(res);
    } catch (err: any) {
      Alert.alert("Verification Failed", err.message);
    } finally {
      setLookingUp(false);
    }
  };

  const handlePay = async (pin: string) => {
    setPinOpen(false);
    setBusy(true);
    try {
      const numericAmount =
        category === "DATA" && selectedBundle
          ? Number(selectedBundle.bundlePriceNaira)
          : category === "CABLE" && selectedProduct
          ? Number(selectedProduct.koboAmount) / 100
          : Number(amountNaira);

      if (lookupResult?.minimumVendNaira && numericAmount < lookupResult.minimumVendNaira) {
        throw new Error(`Minimum amount for this account is ₦${lookupResult.minimumVendNaira.toLocaleString()}`);
      }
      if (lookupResult?.maximumVendNaira && numericAmount > lookupResult.maximumVendNaira) {
        throw new Error(`Maximum amount for this account is ₦${lookupResult.maximumVendNaira.toLocaleString()}`);
      }

      const res = await api.payBill({
        idempotencyKey: createIdempotencyKey(),
        category,
        provider,
        customerId: customerId.trim(),
        amountNaira: numericAmount,
        planCode: selectedBundle?.planCode,
        validationToken: lookupResult?.validationToken,
        productCode: selectedProduct?.code,
        customerName: lookupResult?.customerName,
        pin
      });

      await refreshDashboard();
      const tx = res.transaction;
      const meterToken = tx?.metadata?.token;

      if (tx.status === "SUCCESS") {
        if (meterToken) {
          await Clipboard.setStringAsync(String(meterToken));
          Alert.alert(
            "Electricity Token Ready (Copied)",
            `Token: ${meterToken}\nUnits: ${tx.metadata?.totalUnits || "N/A"}\nRef: ${tx.reference}`
          );
        } else {
          Alert.alert("Payment Successful", `Reference: ${tx.reference}`);
        }
        setCustomerId("");
        setAmountNaira("");
        setLookupResult(null);
        setSelectedBundle(null);
        setSelectedProduct(null);
      } else if (tx.status === "PENDING") {
        Alert.alert(
          "Payment Processing",
          `Your ${category.toLowerCase()} payment is pending confirmation.\nRef: ${tx.reference}\nCheck status in Transactions — do NOT pay again.`
        );
        setLookupResult(null);
      } else {
        Alert.alert(
          "Payment Failed & Reversed",
          `Provider rejected the payment and your wallet was refunded.\nRef: ${tx.reference}`
        );
        setLookupResult(null);
      }
    } catch (err: any) {
      Alert.alert("Payment Failed", err.message);
    } finally {
      setBusy(false);
    }
  };

  const providers = catalog[category] || DEFAULT_PROVIDERS[category];
  const effectiveAmount =
    category === "DATA" && selectedBundle
      ? Number(selectedBundle.bundlePriceNaira)
      : category === "CABLE" && selectedProduct
      ? Number(selectedProduct.koboAmount) / 100
      : Number(amountNaira || 0);

  const canPay =
    !busy &&
    customerId.trim().length > 0 &&
    effectiveAmount >= 50 &&
    (!needsLookup || Boolean(lookupResult?.validationToken)) &&
    (category !== "DATA" || Boolean(selectedBundle)) &&
    (category !== "CABLE" || Boolean(selectedProduct));

  const idLabel =
    category === "AIRTIME" || category === "DATA"
      ? "Phone Number (11 digits)"
      : category === "ELECTRICITY"
      ? "Meter / Account Number"
      : category === "CABLE"
      ? "Smartcard / Decoder Number"
      : "Betting Account ID / User ID";

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <Text style={styles.label}>Category</Text>
      <View style={styles.row}>
        {CATEGORIES.map((c) => (
          <TouchableOpacity
            key={c}
            onPress={() => selectCategory(c)}
            style={[styles.chip, category === c && styles.chipActive]}
          >
            <Text style={[styles.chipText, category === c && { color: "#fff" }]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Provider</Text>
      <View style={styles.row}>
        {providers.map((p) => (
          <TouchableOpacity
            key={p.code}
            onPress={() => {
              setProvider(p.code);
              resetLookup();
            }}
            style={[styles.chip, provider === p.code && styles.chipActive]}
          >
            <Text style={[styles.chipText, provider === p.code && { color: "#fff" }]}>{p.name}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {category === "ELECTRICITY" && (
        <>
          <Text style={styles.label}>Meter Type</Text>
          <View style={styles.row}>
            {(["prepaid", "postpaid"] as const).map((mt) => (
              <TouchableOpacity
                key={mt}
                onPress={() => {
                  setMeterType(mt);
                  resetLookup();
                }}
                style={[styles.chip, meterType === mt && styles.chipActive]}
              >
                <Text style={[styles.chipText, meterType === mt && { color: "#fff" }]}>
                  {mt.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      <Text style={styles.label}>{idLabel}</Text>
      <View style={styles.idRow}>
        <TextInput
          keyboardType={category === "BETTING" ? "default" : "number-pad"}
          placeholder={category === "BETTING" ? "Enter betting User ID" : "Enter customer number"}
          value={customerId}
          onChangeText={(v) => {
            setCustomerId(v);
            resetLookup();
          }}
          style={[styles.input, { flex: 1, marginBottom: 0 }]}
        />
        {needsLookup && (
          <TouchableOpacity
            style={[styles.verifyBtn, (!customerId.trim() || lookingUp) && { opacity: 0.6 }]}
            onPress={handleLookup}
            disabled={!customerId.trim() || lookingUp}
          >
            {lookingUp ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.verifyBtnText}>Verify</Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      {lookupResult && (
        <View style={styles.verifiedBox}>
          <Text style={styles.verifiedTitle}>✓ {lookupResult.customerName}</Text>
          {lookupResult.address ? (
            <Text style={styles.verifiedSub}>{lookupResult.address}</Text>
          ) : null}
          {lookupResult.currentProduct?.name ? (
            <Text style={styles.verifiedSub}>Current Package: {lookupResult.currentProduct.name}</Text>
          ) : null}
          {lookupResult.minimumVendNaira !== undefined ? (
            <Text style={styles.verifiedSub}>
              Min: ₦{lookupResult.minimumVendNaira.toLocaleString()}
              {lookupResult.maximumVendNaira !== undefined
                ? ` • Max: ₦${lookupResult.maximumVendNaira.toLocaleString()}`
                : ""}
            </Text>
          ) : null}
        </View>
      )}

      {category === "DATA" && (
        <>
          <Text style={styles.label}>Select Data Bundle</Text>
          {loadingOptions ? (
            <ActivityIndicator color={colors.primary} style={{ marginBottom: 14 }} />
          ) : (
            <View style={styles.listBox}>
              {bundles.map((b) => {
                const active = selectedBundle?.planCode === b.planCode;
                return (
                  <TouchableOpacity
                    key={b.planCode}
                    style={[styles.optionRow, active && styles.optionRowActive]}
                    onPress={() => {
                      setSelectedBundle(b);
                      setAmountNaira(String(b.bundlePriceNaira));
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.optionTitle, active && { color: "#fff" }]}>
                        {b.bundleValue} • {b.bundleValidity}
                      </Text>
                      <Text style={[styles.optionSub, active && { color: "#E2E8F0" }]}>
                        {b.planName}
                      </Text>
                    </View>
                    <Text style={[styles.optionPrice, active && { color: "#fff" }]}>
                      ₦{Number(b.bundlePriceNaira).toLocaleString()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {bundles.length === 0 && (
                <Text style={styles.emptyHint}>No bundles available for {provider}.</Text>
              )}
            </View>
          )}
        </>
      )}

      {category === "CABLE" && (
        <>
          <Text style={styles.label}>Select Bouquet / Package</Text>
          {loadingOptions ? (
            <ActivityIndicator color={colors.primary} style={{ marginBottom: 14 }} />
          ) : (
            <View style={styles.listBox}>
              {products.map((p) => {
                const active = selectedProduct?.code === p.code;
                return (
                  <TouchableOpacity
                    key={p.code}
                    style={[styles.optionRow, active && styles.optionRowActive]}
                    onPress={() => {
                      setSelectedProduct(p);
                      setAmountNaira(String(p.koboAmount / 100));
                    }}
                  >
                    <Text style={[styles.optionTitle, { flex: 1 }, active && { color: "#fff" }]}>
                      {p.name}
                    </Text>
                    <Text style={[styles.optionPrice, active && { color: "#fff" }]}>
                      ₦{(p.koboAmount / 100).toLocaleString()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              {products.length === 0 && (
                <Text style={styles.emptyHint}>No packages available for {provider}.</Text>
              )}
            </View>
          )}
        </>
      )}

      {category !== "DATA" && category !== "CABLE" && (
        <>
          <Text style={styles.label}>Amount (₦)</Text>
          <View style={styles.row}>
            {QUICK_AMOUNTS.map((amt) => (
              <TouchableOpacity
                key={amt}
                onPress={() => setAmountNaira(String(amt))}
                style={[styles.chip, amountNaira === String(amt) && styles.chipActive]}
              >
                <Text style={[styles.chipText, amountNaira === String(amt) && { color: "#fff" }]}>
                  ₦{amt.toLocaleString()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <TextInput
            keyboardType="numeric"
            placeholder="e.g. 1000"
            value={amountNaira}
            onChangeText={setAmountNaira}
            style={styles.input}
          />
        </>
      )}

      {category === "BETTING" && (
        <Text style={styles.responsibleNote}>
          18+ only. EFIKPAY transfers funds directly into your betting wallet — please bet responsibly.
        </Text>
      )}

      <TouchableOpacity
        style={[styles.btn, !canPay && { opacity: 0.5 }]}
        disabled={!canPay}
        onPress={() => setPinOpen(true)}
      >
        <Text style={styles.btnText}>
          {busy
            ? "Processing..."
            : `Pay ${provider}${effectiveAmount > 0 ? ` • ₦${effectiveAmount.toLocaleString()}` : ""}`}
        </Text>
      </TouchableOpacity>

      <PinModal
        visible={pinOpen}
        subtitle={`Confirm ₦${effectiveAmount.toLocaleString()} ${category} payment (${provider})`}
        onCancel={() => setPinOpen(false)}
        onConfirm={handlePay}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  label: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 8, marginTop: 6 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: {
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 12, fontWeight: "600", color: colors.text },
  idRow: { flexDirection: "row", gap: 8, marginBottom: 12, alignItems: "center" },
  verifyBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    minWidth: 76,
    alignItems: "center"
  },
  verifyBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  verifiedBox: { backgroundColor: "#DCFCE7", padding: 12, borderRadius: 10, marginBottom: 12 },
  verifiedTitle: { color: colors.success, fontWeight: "700", fontSize: 13 },
  verifiedSub: { color: colors.success, fontSize: 11, marginTop: 2 },
  listBox: { marginBottom: 14, gap: 8 },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border
  },
  optionRowActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionTitle: { fontWeight: "700", color: colors.text, fontSize: 13 },
  optionSub: { fontSize: 11, color: colors.muted, marginTop: 2 },
  optionPrice: { fontWeight: "800", color: colors.primary, fontSize: 13, marginLeft: 8 },
  emptyHint: { fontSize: 12, color: colors.muted, fontStyle: "italic" },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14
  },
  responsibleNote: { fontSize: 11, color: colors.muted, marginBottom: 12, lineHeight: 16 },
  btn: { backgroundColor: colors.primary, padding: 16, borderRadius: 12, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 16 }
});
