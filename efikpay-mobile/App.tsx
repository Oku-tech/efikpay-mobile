import "./src/webAlert";
import React from "react";
import { ActivityIndicator, View } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";

import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { colors } from "./src/theme/colors";
import { LoginScreen } from "./src/screens/LoginScreen";
import { RegisterScreen } from "./src/screens/RegisterScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { TransferScreen } from "./src/screens/TransferScreen";
import { BillsScreen } from "./src/screens/BillsScreen";
import { MerchantScreen } from "./src/screens/MerchantScreen";
import { TransactionsScreen } from "./src/screens/TransactionsScreen";
import { ProfileKycScreen } from "./src/screens/ProfileKycScreen";

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

function MainTabs() {
  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: colors.primary,
        headerStyle: { backgroundColor: "#fff" },
        tabBarIcon: ({ color, size }) => {
          const icons: Record<string, any> = {
            Home: "home",
            Transfer: "send",
            Bills: "receipt",
            Merchant: "storefront",
            Transactions: "list"
          };
          return <Ionicons name={icons[route.name] || "ellipse"} size={size} color={color} />;
        }
      })}
    >
      <Tabs.Screen name="Home" component={HomeScreen} options={{ title: "EFIKPAY" }} />
      <Tabs.Screen name="Transfer" component={TransferScreen} />
      <Tabs.Screen name="Bills" component={BillsScreen} />
      <Tabs.Screen name="Merchant" component={MerchantScreen} />
      <Tabs.Screen name="Transactions" component={TransactionsScreen} />
    </Tabs.Navigator>
  );
}

function RootNavigator() {
  const { token, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <Stack.Navigator key={token ? "authenticated" : "unauthenticated"}>
      {token ? (
        <>
          <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
          <Stack.Screen name="Profile" component={ProfileKycScreen} options={{ title: "Profile & KYC" }} />
        </>
      ) : (
        <>
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
          <Stack.Screen name="Register" component={RegisterScreen} options={{ title: "Create Account" }} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
    </AuthProvider>
  );
}
