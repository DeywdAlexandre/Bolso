import React, { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { router, Stack } from "expo-router";

import { EmptyState } from "@/components/EmptyState";
import { PeriodSelector, type Period } from "@/components/PeriodSelector";
import { TransactionItem } from "@/components/TransactionItem";
import { TransferItem } from "@/components/accounts/TransferItem";
import { useAppData } from "@/contexts/AppDataContext";
import { AccountChip } from "@/components/accounts/AccountChip";
import { useColors } from "@/hooks/useColors";
import type { Category, Transaction, Transfer } from "@/lib/types";

type HistoryRow =
  | { kind: "tx"; id: string; date: string; createdAt: string; tx: Transaction }
  | { kind: "transfer"; id: string; date: string; createdAt: string; transfer: Transfer };

function normalizeSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export default function HistoryScreen() {
  const colors = useColors();
  const { transactions, categories, accounts, transfers, ready } = useAppData();
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived), [accounts]);
  // "all" | "none" (sem conta) | id da conta
  const [accountFilter, setAccountFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const now = new Date();
  const [period, setPeriod] = useState<Period>({
    mode: "month",
    month: now.getMonth(),
    year: now.getFullYear(),
  });

  const categoriesById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const accountsById = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of accounts) map.set(a.id, a.name);
    return map;
  }, [accounts]);

  const normalizedQuery = useMemo(() => normalizeSearch(query), [query]);

  // Transferências aparecem no extrato (sem entrar em gastos/entradas), no mesmo período, filtro de conta e busca.
  const items = useMemo<HistoryRow[]>(() => {
    const inPeriod = (iso: string) => {
      const [year, month] = iso.slice(0, 10).split("-").map(Number);
      if (period.mode === "month") return (month - 1) === period.month && year === period.year;
      if (period.mode === "year") return year === period.year;
      if (period.mode === "range" && period.startDate && period.endDate) {
        const day = iso.slice(0, 10);
        return day >= period.startDate && day <= period.endDate;
      }
      return true;
    };

    const txRows: HistoryRow[] = [];
    for (const t of transactions) {
      if (accountFilter === "none" && t.accountId) continue;
      if (accountFilter !== "all" && accountFilter !== "none" && t.accountId !== accountFilter) continue;
      if (!inPeriod(t.date)) continue;
      if (normalizedQuery) {
        const catName = categoriesById.get(t.categoryId)?.name ?? "";
        const accName = t.accountId ? accountsById.get(t.accountId) ?? "" : "sem conta";
        const haystack = normalizeSearch(`${t.description} ${catName} ${accName}`);
        if (!haystack.includes(normalizedQuery)) continue;
      }
      txRows.push({ kind: "tx", id: `tx:${t.id}`, date: t.date, createdAt: t.createdAt || "", tx: t });
    }

    const transferRows: HistoryRow[] = [];
    if (accountFilter !== "none") {
      for (const tr of transfers) {
        if (accountFilter !== "all" && tr.fromAccountId !== accountFilter && tr.toAccountId !== accountFilter) continue;
        if (!inPeriod(tr.date)) continue;
        if (normalizedQuery) {
          const fromName = accountsById.get(tr.fromAccountId) ?? "";
          const toName = accountsById.get(tr.toAccountId) ?? "";
          const haystack = normalizeSearch(`transferencia ${fromName} ${toName} ${tr.note ?? ""}`);
          if (!haystack.includes(normalizedQuery)) continue;
        }
        transferRows.push({ kind: "transfer", id: `tr:${tr.id}`, date: tr.date, createdAt: tr.createdAt || "", transfer: tr });
      }
    }

    return [...txRows, ...transferRows].sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [transactions, transfers, period, accountFilter, normalizedQuery, categoriesById, accountsById]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: "Extrato Completo" }} />

      <View style={[styles.filterBar, { backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border }]}>
        <PeriodSelector period={period} onChange={setPeriod} enableRange />

        <View style={[styles.searchBox, { backgroundColor: colors.muted, borderColor: colors.border }]}>
          <Feather name="search" size={16} color={colors.mutedForeground} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar descrição, categoria ou conta..."
            placeholderTextColor={colors.mutedForeground}
            style={[styles.searchInput, { color: colors.foreground }]}
            returnKeyType="search"
            autoCorrect={false}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityLabel="Limpar busca">
              <Feather name="x-circle" size={16} color={colors.mutedForeground} />
            </Pressable>
          )}
        </View>

        {activeAccounts.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.accountFilter}>
            <AccountChip label="Todas as contas" active={accountFilter === "all"} onPress={() => setAccountFilter("all")} />
            {activeAccounts.map((a) => (
              <AccountChip
                key={a.id}
                label={a.name}
                color={a.color}
                active={accountFilter === a.id}
                onPress={() => setAccountFilter(a.id)}
              />
            ))}
            <AccountChip label="Sem conta" active={accountFilter === "none"} onPress={() => setAccountFilter("none")} />
          </ScrollView>
        )}
      </View>

      {!ready ? (
        <View style={[styles.scroll, styles.skeletonList]}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={[styles.skeleton, { backgroundColor: colors.muted }]} />
          ))}
        </View>
      ) : items.length === 0 ? (
        <View style={{ marginTop: 60, paddingHorizontal: 20 }}>
          <EmptyState
            icon={normalizedQuery ? "search" : "inbox"}
            title="Nada por aqui"
            description={
              normalizedQuery
                ? `Nenhum resultado para "${query.trim()}" neste período.`
                : "Nenhuma transação encontrada para este período."
            }
          />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.scroll, { paddingBottom: 40 }]}
          showsVerticalScrollIndicator={false}
          initialNumToRender={20}
          maxToRenderPerBatch={20}
          windowSize={10}
          ListHeaderComponent={
            <Text style={[styles.resultCount, { color: colors.mutedForeground }]}>
              {items.length} {items.length === 1 ? "lançamento" : "lançamentos"}
            </Text>
          }
          ItemSeparatorComponent={() => <View style={[styles.divider, { backgroundColor: colors.border }]} />}
          renderItem={({ item, index }) => {
            const isFirst = index === 0;
            const isLast = index === items.length - 1;
            return (
              <View
                style={[
                  styles.rowContainer,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  isFirst && styles.rowFirst,
                  isLast && styles.rowLast,
                ]}
              >
                {item.kind === "tx" ? (
                  <TransactionItem
                    transaction={item.tx}
                    category={categoriesById.get(item.tx.categoryId)}
                    onPress={() => router.push({ pathname: "/transaction/[id]", params: { id: item.tx.id } })}
                  />
                ) : (
                  <TransferItem
                    transfer={item.transfer}
                    onPress={() => router.push({ pathname: "/accounts/transfer", params: { id: item.transfer.id } } as never)}
                  />
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  filterBar: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    paddingVertical: 0,
  },
  scroll: {
    padding: 20,
  },
  resultCount: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    marginBottom: 8,
    marginLeft: 4,
  },
  accountFilter: { gap: 8, paddingTop: 2 },
  rowContainer: {
    paddingHorizontal: 16,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 4,
  },
  rowLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    paddingBottom: 4,
  },
  skeletonList: { gap: 12 },
  skeleton: {
    height: 70,
    borderRadius: 16,
  },
  divider: {
    height: 1,
    marginHorizontal: 16,
  },
});
