import { Alert, Platform } from "react-native";

// Browsers ignore React Native's Alert, so show a browser pop-up instead
if (Platform.OS === "web") {
  Alert.alert = (title, message, buttons) => {
    const text = [title, message].filter(Boolean).join("\n\n");
    const cancel = buttons?.find((b) => b.style === "cancel");
    const action = buttons?.find((b) => b.style !== "cancel");
    if (cancel && action) {
      (window.confirm(text) ? action : cancel).onPress?.();
    } else {
      window.alert(text);
      (action ?? cancel)?.onPress?.();
    }
  };
}
