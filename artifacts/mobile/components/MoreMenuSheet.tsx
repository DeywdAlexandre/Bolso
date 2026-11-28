import React from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { useColors } from "@/hooks/useColors";
import { APP_MODULES, MORE_SHORTCUTS } from "@/lib/modules";
import type { TabName } from "@/lib/types";

type Props = {
  visible: boolean;
  activeRouteName?: string;
  onClose: () => void;
  onSelectTab: (tab: TabName) => void;
};

/** Gaveta inferior ("Mais") que dá acesso em 1 toque a todos os módulos e atalhos do app. */
export function MoreMenuSheet({ visible, activeRouteName, onClose, onSelectTab }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const haptic = () => {
    if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
  };

  const openModule = (tab: TabName) => {
    haptic();
    onClose();
    onSelectTab(tab);
  };

  const openRoute = (route: string) => {
    haptic();
    onClose();
    router.push(route as any);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: colors.foreground }]}>Todos os módulos</Text>
              <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
                Acesse qualquer área do Prisma em 1 toque
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={[styles.closeBtn, { backgroundColor: colors.muted }]}>
              <Feather name="x" size={18} color={colors.foreground} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 18 }}>
            {/* Grade 2x3 de módulos */}
            <View style={styles.moduleGrid}>
              {APP_MODULES.map((m) => {
                const active = activeRouteName === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => openModule(m.id)}
                    style={({ pressed }) => [
                      styles.moduleCard,
                      {
                        backgroundColor: active ? m.accent + "18" : colors.background,
                        borderColor: active ? m.accent : colors.border,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <View style={[styles.moduleIcon, { backgroundColor: m.accent + "20" }]}>
                      <Ionicons name={active ? m.iconActive : m.icon} size={22} color={m.accent} />
                    </View>
                    <Text style={[styles.moduleTitle, { color: colors.foreground }]} numberOfLines={1}>
                      {m.title}
                    </Text>
                    <Text style={[styles.moduleDesc, { color: colors.mutedForeground }]} numberOfLines={1}>
                      {m.description}
                    </Text>
                  </Pressable>
                );
              })}

              {/* 6º card simétrico: Personalizar barra/widgets */}
              <Pressable
                onPress={() => openRoute("/settings/customize-tabs")}
                style={({ pressed }) => [
                  styles.moduleCard,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <View style={[styles.moduleIcon, { backgroundColor: colors.primary + "1F" }]}>
                  <Feather name="sliders" size={20} color={colors.primary} />
                </View>
                <Text style={[styles.moduleTitle, { color: colors.foreground }]} numberOfLines={1}>
                  Personalizar
                </Text>
                <Text style={[styles.moduleDesc, { color: colors.mutedForeground }]} numberOfLines={1}>
                  Favoritos e Início
                </Text>
              </Pressable>
            </View>

            {/* Atalhos rápidos */}
            <View style={{ gap: 10 }}>
              <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
                Atalhos rápidos
              </Text>
              <View style={styles.shortcutGrid}>
                {MORE_SHORTCUTS.map((sc) => (
                  <Pressable
                    key={sc.key}
                    onPress={() => openRoute(sc.route)}
                    style={({ pressed }) => [
                      styles.shortcutChip,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Feather name={sc.icon} size={15} color={colors.primary} />
                    <Text style={[styles.shortcutText, { color: colors.foreground }]} numberOfLines={1}>
                      {sc.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: "82%",
    gap: 16,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 4,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  subtitle: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  moduleGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  moduleCard: {
    width: "48.3%",
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  moduleIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  moduleTitle: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  moduleDesc: {
    fontSize: 11.5,
    fontFamily: "Inter_400Regular",
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  shortcutGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  shortcutChip: {
    width: "31.5%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
  },
  shortcutText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
});
