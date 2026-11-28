import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { ContactAvatar } from "@/components/ContactAvatar";
import { useColors } from "@/hooks/useColors";
import type { LoanContactSummary } from "@/hooks/useLoansDashboard";
import { formatCurrency, formatDate } from "@/lib/format";
import type { LoanContact } from "@/lib/types";

interface ContactItemCardProps {
  item: LoanContact;
  summary?: Omit<LoanContactSummary, "contact">;
}

export function ContactItemCard({ item, summary }: ContactItemCardProps) {
  const colors = useColors();

  const hasOverdue = (summary?.overdueCount ?? 0) > 0;
  const toReceive = summary?.toReceive ?? 0;
  const toPay = summary?.toPay ?? 0;
  const isSettled = summary ? summary.totalCount > 0 && summary.activeCount === 0 : false;

  return (
    <Pressable
      onPress={() => router.push({ pathname: "/loans/[id]", params: { id: item.id } })}
      style={({ pressed }) => [
        styles.contactCard,
        {
          backgroundColor: colors.card,
          borderColor: hasOverdue ? colors.destructive + "66" : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <ContactAvatar name={item.name} photo={item.photo} size={50} />
      <View style={styles.contactInfo}>
        <View style={styles.nameRow}>
          <Text numberOfLines={1} style={[styles.contactName, { color: colors.foreground }]}>
            {item.name}
          </Text>
          {hasOverdue && (
            <View style={[styles.overdueBadge, { backgroundColor: colors.destructive + "1F" }]}>
              <Feather name="alert-circle" size={11} color={colors.destructive} />
              <Text style={[styles.overdueText, { color: colors.destructive }]}>
                {summary!.overdueCount === 1 ? "Atrasado" : `${summary!.overdueCount} atrasados`}
              </Text>
            </View>
          )}
        </View>

        {toReceive > 0.01 || toPay > 0.01 ? (
          <View style={styles.balanceRow}>
            {toReceive > 0.01 && (
              <Text style={[styles.balanceText, { color: colors.income }]}>
                Me deve {formatCurrency(toReceive)}
              </Text>
            )}
            {toReceive > 0.01 && toPay > 0.01 && (
              <Text style={{ color: colors.mutedForeground, fontSize: 12 }}>·</Text>
            )}
            {toPay > 0.01 && (
              <Text style={[styles.balanceText, { color: colors.expense }]}>
                Devo {formatCurrency(toPay)}
              </Text>
            )}
          </View>
        ) : (
          <Text style={[styles.contactSub, { color: isSettled ? colors.income : colors.mutedForeground }]}>
            {isSettled ? "Quitado" : "Sem empréstimos ativos"}
          </Text>
        )}

        {summary?.nextDueDate && (
          <Text style={[styles.dueHint, { color: hasOverdue ? colors.destructive : colors.mutedForeground }]}>
            {hasOverdue ? "Vencido em " : "Próximo vencimento: "}
            {formatDate(summary.nextDueDate)}
          </Text>
        )}
      </View>
      <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  contactCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    gap: 14,
  },
  contactInfo: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  contactName: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    flexShrink: 1,
  },
  overdueBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  overdueText: {
    fontSize: 10.5,
    fontFamily: "Inter_700Bold",
  },
  balanceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  balanceText: {
    fontSize: 13,
    fontFamily: "Inter_700Bold",
  },
  contactSub: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  dueHint: {
    fontSize: 11.5,
    fontFamily: "Inter_500Medium",
  },
});
