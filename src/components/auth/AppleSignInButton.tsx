import * as AppleAuthentication from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { isAppleSignInAvailable } from "@/lib/auth";
import { useTheme } from "@/theme/useTheme";

/**
 * Apple'ın kendi "Apple ile devam et" düğmesi (App Store yönergesi gereği sistem düğmesi).
 * Yalnızca iOS'ta ve cihaz destekliyorsa çizilir; Android/web'de hiçbir şey çizmez.
 * Google düğmesiyle aynı yükseklik ve köşe yarıçapı.
 */
export function AppleSignInButton({
  onPress,
  disabled = false,
}: {
  onPress: () => void;
  disabled?: boolean;
}) {
  const { resolved } = useTheme();
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    void isAppleSignInAvailable().then((ok) => {
      if (active) setAvailable(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!available) return null;

  return (
    <View
      style={disabled ? styles.disabled : undefined}
      pointerEvents={disabled ? "none" : "auto"}
    >
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={
          resolved === "dark"
            ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
            : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
        }
        cornerRadius={28}
        style={styles.button}
        onPress={onPress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  button: { width: "100%", height: 56 },
  disabled: { opacity: 0.5 },
});
