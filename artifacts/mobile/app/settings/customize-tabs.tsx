import React, { useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { Feather, Ionicons } from "@expo/vector-icons";
import { router, Stack } from "expo-router";

import { useColors } from "@/hooks/useColors";
import { useSettings } from "@/contexts/SettingsContext";
import { APP_MODULES, resolvePinnedTabs } from "@/lib/modules";
import type { ModuleTabName } from "@/lib/types";

export default function CustomizeTabsScreen() {
  const colors = useColors();
  const { settings, updateSettings } = useSettings();

  const [pinned, setPinned] = useState<ModuleTabName[]>(() =>
    resolvePinnedTabs(settings.activeTabs),
  );
  const [hiddenWidgets, setHiddenWidgets] = useState<ModuleTabName[]>(
    () => settings.hiddenWidgets ?? [],
  );

  const togglePinned = (id: ModuleTabName) => {
    if (pinned.includes(id)) {
      setPinned(pinned.filter((x) => x !== id));
      return;
    }
    if (pinned.length >= 2) {
      // Substitui o segundo favorito automaticamente para evitar bloqueio irritante
      setPinned([pinned[0]!, id]);
      return;
    }
    setPinned([...pinned, id]);
  };

  const toggleWidget = (id: ModuleTabName, visible: boolean) => {
    setHiddenWidgets((prev) =>
      visible ? prev.filter((x) => x !== id) : prev.includes(id) ? prev : [...prev, id],
    );
  };

  const handleSave = async () => {
    if (pinned.length !== 2) {
      Alert.alert(
        "Escolha 2 favoritos",
        "Selecione 2 módulos para fixar na barra inferior (ao lado de Início e Mais).",
      );
      return;
    }
    await updateSettings({
      activeTabs: ["index", pinned[0]!, pinned[1]!],
      hiddenWidgets,
    });
    router.back();
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: "Menu e Tela Inicial",
          headerLeft: () => (
            <Pressable
              onPress={() => router.back()}
              hitSlop={12}
              style={{ marginLeft: -10, padding: 8 }}
            >
              <Feather name="arrow-left" size={24} color={colors.foreground} />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={styles.container}
      >
        {/* Seção 1: 2 favoritos fixos na barra inferior */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={[styles.title, { color: colors.foreground }]}>
              Favoritos da barra inferior
            </Text>
            <View style={[styles.countPill, { backgroundColor: colors.primary + "1F" }]}>
              <Text style={[styles.countText, { color: colors.primary }]}>
                {pinned.length}/2 fixados
              </Text>
            </View>
          </View>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Início e Mais ficam sempre fixos na barra inferior. Escolha seus 2 módulos favoritos para acesso direto — todos os outros continuam a 1 toque no botão Mais.
          </Text>

          <View style={styles.listContainer}>
            {APP_MODULES.map((m) => {
              const idx = pinned.indexOf(m.id);
              const isPinned = idx >= 0;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => togglePinned(m.id)}
                  style={[
                    styles.tabRow,
                    {
                      backgroundColor: colors.card,
                      borderColor: isPinned ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.iconBox,
                      { backgroundColor: m.accent + "1E" },
                    ]}
                  >
                    <Ionicons
                      name={isPinned ? m.iconActive : m.icon}
                      size={22}
                      color={m.accent}
                    />
                  </View>

                  <View style={styles.infoBox}>
                    <Text style={[styles.label, { color: colors.foreground }]}>{m.title}</Text>
                    <Text style={[styles.desc, { color: colors.mutedForeground }]}>{m.description}</Text>
                  </View>

                  <View
                    style={[
                      styles.badge,
                      {
                        borderColor: isPinned ? colors.primary : colors.border,
                        backgroundColor: isPinned ? colors.primary : "transparent",
                      },
                    ]}
                  >
                    {isPinned ? (
                      <Text style={{ color: colors.primaryForeground, fontSize: 11, fontFamily: "Inter_700Bold" }}>
                        #{idx + 1}
                      </Text>
                    ) : (
                      <Feather name="plus" size={14} color={colors.mutedForeground} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Seção 2: Widgets visíveis na Home */}
        <View style={styles.section}>
          <Text style={[styles.title, { color: colors.foreground }]}>
            Widgets na tela Início
          </Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Todos os módulos aparecem na tela Início por padrão. Ocultar um card aqui não remove o módulo do app.
          </Text>

          <View style={[styles.widgetBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {APP_MODULES.map((m, i) => {
              const visible = !hiddenWidgets.includes(m.id);
              return (
                <View
                  key={m.id}
                  style={[
                    styles.widgetRow,
                    i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                  ]}
                >
                  <Ionicons name={m.icon} size={20} color={m.accent} />
                  <Text style={[styles.widgetLabel, { color: colors.foreground }]}>{m.title}</Text>
                  <Switch
                    value={visible}
                    onValueChange={(v) => toggleWidget(m.id, v)}
                    trackColor={{ false: colors.muted, true: colors.primary + "55" }}
                    thumbColor={visible ? colors.primary : "#777"}
                  />
                </View>
              );
            })}
          </View>
        </View>

        <Pressable
          onPress={handleSave}
          style={({ pressed }) => [
            styles.saveBtn,
            { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={[styles.saveText, { color: colors.primaryForeground }]}>
            Salvar preferências
          </Text>
        </Pressable>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingBottom: 60, gap: 26 },
  section: { gap: 10 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: { fontSize: 17, fontFamily: "Inter_700Bold" },
  countPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  countText: { fontSize: 11, fontFamily: "Inter_700Bold" },
  subtitle: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 19 },
  listContainer: { gap: 10, marginTop: 4 },
  tabRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    gap: 14,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  infoBox: { flex: 1, gap: 2 },
  label: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  desc: { fontSize: 12, fontFamily: "Inter_400Regular", lineHeight: 16 },
  badge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  widgetBox: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    marginTop: 4,
  },
  widgetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  widgetLabel: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  saveBtn: {
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  saveText: { fontSize: 15, fontFamily: "Inter_700Bold" },
});
