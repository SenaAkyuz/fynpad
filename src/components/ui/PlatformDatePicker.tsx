import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";
import { fromISODate, toISODate } from "@/lib/format";
import { useTheme } from "@/theme/useTheme";

export type PlatformDatePickerProps = {
  visible: boolean;
  /** Seçili tarih (YYYY-MM-DD). */
  value: string;
  minimumDate?: string;
  maximumDate?: string;
  /** Kullanıcı bir tarih ONAYLADIĞINDA (YYYY-MM-DD). */
  onChange: (iso: string) => void;
  /** Seçici kapandığında (onaylı ya da iptal). */
  onClose: () => void;
};

/**
 * Platformlar arası tarih seçici — iki platformda da aynı akış: dokun → takvim açılır → seç → kapanır.
 * - Android: sistemin takvim diyaloğu (onay = seçim, iptal = kapanış).
 * - iOS: alttan açılan sayfada satır içi takvim + "Uygula"; arka plana dokunmak iptal eder.
 *   (Eski `compact` görünüm satırın yanına küçük bir düğme ekliyor, ikinci dokunuş istiyordu.)
 */
export function PlatformDatePicker({
  visible,
  value,
  minimumDate,
  maximumDate,
  onChange,
  onClose,
}: PlatformDatePickerProps) {
  const { t } = useTranslation();
  const { colors, resolved } = useTheme();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(() => fromISODate(value));

  // Her açılışta güncel değerden başla.
  useEffect(() => {
    if (visible) setDraft(fromISODate(value));
  }, [visible, value]);

  const min = minimumDate ? fromISODate(minimumDate) : undefined;
  const max = maximumDate ? fromISODate(maximumDate) : undefined;

  if (Platform.OS !== "ios") {
    if (!visible) return null;
    return (
      <DateTimePicker
        value={fromISODate(value)}
        mode="date"
        display="default"
        minimumDate={min}
        maximumDate={max}
        onChange={(event: DateTimePickerEvent, selected?: Date) => {
          onClose();
          if (event.type === "set" && selected) onChange(toISODate(selected));
        }}
      />
    );
  }

  const confirm = () => {
    onChange(toISODate(draft));
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("common.cancel")}
          style={styles.backdrop}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surfaceContainerLowest,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <View
            style={[
              styles.grabber,
              { backgroundColor: colors.surfaceContainerHigh },
            ]}
          />
          <DateTimePicker
            value={draft}
            mode="date"
            display="inline"
            themeVariant={resolved === "dark" ? "dark" : "light"}
            accentColor={colors.onSurface}
            minimumDate={min}
            maximumDate={max}
            onChange={(_event: DateTimePickerEvent, selected?: Date) => {
              if (selected) setDraft(selected);
            }}
            style={styles.picker}
          />
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: colors.surfaceContainer },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.buttonLabel, { color: colors.onSurface }]}>
                {t("common.cancel")}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={confirm}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: colors.onSurface },
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.buttonLabel,
                  { color: colors.surfaceContainerLowest },
                ]}
              >
                {t("common.apply")}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 16,
    paddingTop: 10,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    marginBottom: 6,
  },
  picker: { alignSelf: "center" },
  actions: { flexDirection: "row", gap: 10, marginTop: 8 },
  button: {
    flex: 1,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonLabel: {
    fontFamily: "Geist_600SemiBold",
    fontWeight: "600",
    fontSize: 16,
  },
  pressed: { opacity: 0.8 },
});
