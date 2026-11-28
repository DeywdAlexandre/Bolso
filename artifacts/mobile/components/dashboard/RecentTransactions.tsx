import React, { useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { EmptyState } from "@/components/EmptyState";
import { IconCircle } from "@/components/IconCircle";
import { useColors } from "@/hooks/useColors";
import { formatCurrency, localDayStart, toIsoDay } from "@/lib/format";
import { paymentMethodLabel, splitRecentTransactions } from "@/lib/accounts";
import type { Account, Category, Transaction } from "@/lib/types";

const MONTH_NAMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "Hoje", "Ontem" ou "17 de outubro" para o título de cada grupo de dias. */
function dayLabel(iso: string): string {
  const dayStr = iso.slice(0, 10);
  const today = new Date();
  if (dayStr === toIsoDay(today)) return "Hoje";
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (dayStr === toIsoDay(yesterday)) return "Ontem";
  const d = localDayStart(dayStr);
  const base = `${d.getDate()} de ${MONTH_NAMES[d.getMonth()]}`;
  return d.getFullYear() === today.getFullYear() ? base : `${base} de ${d.getFullYear()}`;
}

type ActivityTab = "account" | "card";

interface RecentTransactionsProps {
  recent: Transaction[];
  recentAccount?: Transaction[];
  recentCard?: Transaction[];
  accountTotal?: number;
  cardTotal?: number;
  categories: Category[];
  accounts?: Account[];
}

export function RecentTransactions({
  recent,
  recentAccount,
  recentCard,
  accountTotal,
  cardTotal,
  categories,
  accounts = [],
}: RecentTransactionsProps) {
  const colors = useColors();

  const split = useMemo(() => {
    if (recentAccount !== undefined && recentCard !== undefined) {
      return {
        account: recentAccount,
        card: recentCard,
        accountTotal: accountTotal ?? recentAccount.length,
        cardTotal: cardTotal ?? recentCard.length,
      };
    }
    return splitRecentTransactions(recent, accounts, 6);
  }, [recent, recentAccount, recentCard, accountTotal, cardTotal, accounts]);

  const [tab, setTab] = useState<ActivityTab>(() =>
    split.account.length === 0 && split.card.length > 0 ? "card" : "account",
  );

  const categoriesById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const accountsById = useMemo(() => {
    const map = new Map<string, Account>();
    for (const a of accounts) map.set(a.id, a);
    return map;
  }, [accounts]);

  const hasAny = split.accountTotal > 0 || split.cardTotal > 0;
  const activeList = tab === "account" ? split.account : split.card;

  const handleSelectTab = (next: ActivityTab) => {
    if (next === tab) return;
    if (Platform.OS !== "web") {
      void Haptics.selectionAsync();
    }
    setTab(next);
  };

  return (
    <View style={styles.recentContainer}>
      <View style={styles.recentHeader}>
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          Últimas Atividades
        </Text>
        {hasAny && (
          <Pressable onPress={() => router.push("/history")}>
            <Text style={[styles.seeAll, { color: colors.primary }]}>Ver todas</Text>
          </Pressable>
        )}
      </View>

      {hasAny && (
        <View style={[styles.segmentBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {(
            [
              { key: "account" as const, label: "Contas", icon: "briefcase" as const, count: split.accountTotal },
              { key: "card" as const, label: "Cartão", icon: "credit-card" as const, count: split.cardTotal },
            ]
          ).map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => handleSelectTab(item.key)}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: colors.primary },
                ]}
              >
                <Feather
                  name={item.icon}
                  size={13}
                  color={active ? colors.primaryForeground : colors.mutedForeground}
                />
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? colors.primaryForeground : colors.mutedForeground },
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
                <View
                  style={[
                    styles.countBadge,
                    {
                      backgroundColor: active
                        ? "rgba(255,255,255,0.22)"
                        : colors.muted,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.countText,
                      { color: active ? colors.primaryForeground : colors.mutedForeground },
                    ]}
                  >
                    {item.count}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      {!hasAny ? (
        <EmptyState
          icon="activity"
          title="Nenhuma atividade"
          description="Registre uma transação usando o botão + abaixo."
        />
      ) : activeList.length === 0 ? (
        <View style={[styles.tabEmptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Feather
            name={tab === "card" ? "credit-card" : "briefcase"}
            size={22}
            color={colors.mutedForeground}
          />
          <Text style={[styles.tabEmptyText, { color: colors.mutedForeground }]}>
            {tab === "card"
              ? "Nenhuma compra no cartão de crédito neste período."
              : "Nenhuma movimentação de conta neste período."}
          </Text>
        </View>
      ) : (
        <View style={styles.recentList}>
          {activeList.map((item, idx) => {
            const cat = categoriesById.get(item.categoryId);
            const icon = cat?.icon || "grid";
            const color = cat?.color || colors.mutedForeground;
            const account = item.accountId ? accountsById.get(item.accountId) : undefined;
            const method = paymentMethodLabel(item.paymentMethod);
            const detail = [cat?.name, account?.name, method].filter(Boolean).join(" · ");
            const dayStr = item.date.slice(0, 10);
            const prevDayStr = idx > 0 ? activeList[idx - 1]!.date.slice(0, 10) : null;
            const showDay = idx === 0 || prevDayStr !== dayStr;

            return (
              <React.Fragment key={item.id}>
                {showDay ? (
                  <Text style={[styles.dayTitle, { color: colors.mutedForeground }, idx > 0 && { marginTop: 8 }]}>
                    {dayLabel(dayStr)}
                  </Text>
                ) : null}
                <Pressable
                  onPress={() => router.push(`/transaction/${item.id}`)}
                  style={({ pressed }) => [
                    styles.transactionRow,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <IconCircle name={icon} color={color} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.transactionTitle, { color: colors.foreground }]}
                      numberOfLines={1}
                    >
                      {item.description}
                    </Text>
                    {detail ? (
                      <Text style={[styles.transactionDate, { color: colors.mutedForeground }]} numberOfLines={1}>
                        {detail}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    style={{
                      fontSize: 15,
                      fontFamily: "Inter_700Bold",
                      color: item.type === "income" ? colors.income : colors.foreground,
                    }}
                  >
                    {item.type === "income" ? "+" : "-"} {formatCurrency(item.amount)}
                  </Text>
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  recentContainer: {
    gap: 10,
  },
  recentHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  seeAll: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  segmentBar: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  segmentText: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
  },
  countBadge: {
    minWidth: 20,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    alignItems: "center",
  },
  countText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
  },
  tabEmptyCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    gap: 8,
  },
  tabEmptyText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
  },
  recentList: {
    gap: 8,
  },
  dayTitle: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  transactionRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  transactionTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  transactionDate: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    marginTop: 2,
  },
});
