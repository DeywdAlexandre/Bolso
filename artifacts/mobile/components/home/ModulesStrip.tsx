import React from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";

import { useColors } from "@/hooks/useColors";
import { APP_MODULES } from "@/lib/modules";

type ExtraChip = {
  id: string;
  label: string;
  route: string;
  icon: keyof typeof Feather.glyphMap;
  accent: string;
};

const EXTRA_CHIPS: ExtraChip[] = [
  { id: "budgets", label: "Orçamentos", route: "/budgets", icon: "pie-chart", accent: "#06B6D4" },
  { id: "forecast", label: "Previsão", route: "/forecast", icon: "trending-up", accent: "#10B981" },
];

/** Faixa horizontal de acesso rápido a todos os módulos na Home (estilo Mercado Pago / Nubank). */
export function ModulesStrip() {
  const colors = useColors();

  const go = (route: string) => {
    if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
    router.push(route as any);
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      style={styles.scroll}
    >
      {APP_MODULES.map((m) => (
        <Pressable
          key={m.id}
          onPress={() => go(m.route)}
          style={({ pressed }) => [styles.item, { opacity: pressed ? 0.75 : 1 }]}
        >
          <View
            style={[
              styles.iconBox,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.iconTint, { backgroundColor: m.accent + "1C" }]}>
              <Ionicons name={m.icon} size={22} color={m.accent} />
            </View>
          </View>
          <Text style={[styles.label, { color: colors.foreground }]} numberOfLines={1}>
            {m.shortTitle}
          </Text>
        </Pressable>
      ))}

      {EXTRA_CHIPS.map((c) => (
        <Pressable
          key={c.id}
          onPress={() => go(c.route)}
          style={({ pressed }) => [styles.item, { opacity: pressed ? 0.75 : 1 }]}
        >
          <View
            style={[
              styles.iconBox,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.iconTint, { backgroundColor: c.accent + "1C" }]}>
              <Feather name={c.icon} size={20} color={c.accent} />
            </View>
          </View>
          <Text style={[styles.label, { color: colors.foreground }]} numberOfLines={1}>
            {c.label}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    marginHorizontal: -16,
  },
  row: {
    paddingHorizontal: 16,
    gap: 12,
  },
  item: {
    alignItems: "center",
    width: 68,
    gap: 6,
  },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  iconTint: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 11.5,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
});
