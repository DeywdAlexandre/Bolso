import { Tabs } from "expo-router";
import { Ionicons, Feather } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { MoreMenuSheet } from "@/components/MoreMenuSheet";
import { useChat } from "@/contexts/ChatContext";
import { useColors } from "@/hooks/useColors";
import { useSettings } from "@/contexts/SettingsContext";
import { resolvePinnedTabs } from "@/lib/modules";
import type { TabName } from "@/lib/types";

type IoniconsName = React.ComponentProps<typeof Ionicons>["name"];

const META: Record<
  TabName,
  { title: string; icon: IoniconsName; iconActive: IoniconsName }
> = {
  index: { title: "Início", icon: "home-outline", iconActive: "home" },
  finance: { title: "Finanças", icon: "wallet-outline", iconActive: "wallet" },
  loans: { title: "Emprést.", icon: "briefcase-outline", iconActive: "briefcase" },
  goals: { title: "Metas", icon: "flag-outline", iconActive: "flag" },
  vehicles: {
    title: "Veículos",
    icon: "car-sport-outline",
    iconActive: "car-sport",
  },
  shifts: {
    title: "Escalas",
    icon: "calendar-outline",
    iconActive: "calendar",
  },
};

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <PrismaTabBar {...props} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="finance" />
      <Tabs.Screen name="vehicles" />
      <Tabs.Screen name="goals" />
      <Tabs.Screen name="loans" />
      <Tabs.Screen name="shifts" />
    </Tabs>
  );
}

type TabBarProps = {
  state: {
    index: number;
    routes: { key: string; name: string }[];
  };
  navigation: {
    emit: (event: {
      type: "tabPress";
      target: string;
      canPreventDefault: true;
    }) => { defaultPrevented: boolean };
    navigate: (name: never) => void;
  };
};

function PrismaTabBar({ state, navigation }: TabBarProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { open, unread } = useChat();
  const { settings } = useSettings();
  const [moreOpen, setMoreOpen] = useState(false);

  const isWeb = Platform.OS === "web";
  const bottomInset = isWeb ? 12 : Math.max(insets.bottom, 10);

  const [fav1, fav2] = resolvePinnedTabs(settings.activeTabs);
  const pinnedNames: TabName[] = ["index", fav1, fav2];
  const currentRouteName = state.routes[state.index]?.name;
  const isMoreActive = !!currentRouteName && !pinnedNames.includes(currentRouteName as TabName);

  const navigateToTab = (name: TabName) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const focused = currentRouteName === name;
    const event = navigation.emit({
      type: "tabPress",
      target: route.key,
      canPreventDefault: true,
    });
    if (!focused && !event.defaultPrevented) {
      if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
      navigation.navigate(route.name as never);
    }
  };

  const renderTab = (name: TabName) => {
    const focused = currentRouteName === name;
    const meta = META[name];

    return (
      <Pressable
        key={name}
        accessibilityRole="button"
        accessibilityState={{ selected: focused }}
        onPress={() => navigateToTab(name)}
        style={styles.tab}
      >
        <View
          style={[
            styles.indicator,
            { backgroundColor: focused ? colors.primary : "transparent" },
          ]}
        />
        <Ionicons
          name={focused ? meta.iconActive : meta.icon}
          size={22}
          color={focused ? colors.primary : colors.mutedForeground}
        />
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            {
              color: focused ? colors.primary : colors.mutedForeground,
              fontFamily: focused ? "Inter_600SemiBold" : "Inter_500Medium",
            },
          ]}
        >
          {meta.title}
        </Text>
      </Pressable>
    );
  };

  const handleAiPress = () => {
    if (Platform.OS !== "web")
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    open();
  };

  const handleMorePress = () => {
    if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
    setMoreOpen(true);
  };

  return (
    <>
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            paddingBottom: bottomInset,
            height: 64 + bottomInset,
          },
        ]}
      >
        {renderTab("index")}
        {renderTab(fav1)}

        <View style={styles.aiSlot}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Conversar com a IA"
            onPress={handleAiPress}
            style={({ pressed }) => [
              styles.aiButton,
              {
                backgroundColor: colors.primary,
                borderColor: colors.background,
                transform: [{ scale: pressed ? 0.94 : 1 }],
                shadowColor: colors.primary,
              },
            ]}
          >
            <Feather name="zap" size={26} color={colors.primaryForeground} />
            {unread > 0 ? (
              <View
                style={[
                  styles.badge,
                  { backgroundColor: colors.expense, borderColor: colors.card },
                ]}
              >
                <Text style={styles.badgeText}>
                  {unread > 9 ? "9+" : unread}
                </Text>
              </View>
            ) : null}
          </Pressable>
          <Text
            style={[styles.aiLabel, { color: colors.mutedForeground }]}
            numberOfLines={1}
          >
            Assistente
          </Text>
        </View>

        {renderTab(fav2)}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir todos os módulos"
          accessibilityState={{ selected: isMoreActive || moreOpen }}
          onPress={handleMorePress}
          style={styles.tab}
        >
          <View
            style={[
              styles.indicator,
              { backgroundColor: isMoreActive || moreOpen ? colors.primary : "transparent" },
            ]}
          />
          <Ionicons
            name={isMoreActive || moreOpen ? "grid" : "grid-outline"}
            size={21}
            color={isMoreActive || moreOpen ? colors.primary : colors.mutedForeground}
          />
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              {
                color: isMoreActive || moreOpen ? colors.primary : colors.mutedForeground,
                fontFamily: isMoreActive || moreOpen ? "Inter_600SemiBold" : "Inter_500Medium",
              },
            ]}
          >
            Mais
          </Text>
        </Pressable>
      </View>

      <MoreMenuSheet
        visible={moreOpen}
        activeRouteName={currentRouteName}
        onClose={() => setMoreOpen(false)}
        onSelectTab={navigateToTab}
      />
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    paddingHorizontal: 4,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 3,
    paddingTop: 4,
  },
  indicator: {
    width: 22,
    height: 3,
    borderRadius: 2,
    marginBottom: 2,
  },
  label: {
    fontSize: 10.5,
    letterSpacing: 0.2,
  },
  aiSlot: {
    width: 78,
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 4,
  },
  aiButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -28,
    borderWidth: 5,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 12,
  },
  aiLabel: {
    fontSize: 10.5,
    letterSpacing: 0.2,
    fontFamily: "Inter_600SemiBold",
    marginTop: 2,
  },
  badge: {
    position: "absolute",
    top: 0,
    right: 0,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
});
