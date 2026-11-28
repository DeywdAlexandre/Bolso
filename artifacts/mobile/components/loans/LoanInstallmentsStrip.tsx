import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";

import { useColors } from "@/hooks/useColors";
import { formatCurrency, formatDate, localDayStart, toIsoDay } from "@/lib/format";
import { addMonthsClamped } from "@/lib/loanDue";

type Props = {
  startDate: string;
  installmentsCount: number;
  installmentsPaid: number;
  installmentValue: number;
};

export function LoanInstallmentsStrip({
  startDate,
  installmentsCount,
  installmentsPaid,
  installmentValue,
}: Props) {
  const colors = useColors();
  const baseStart = localDayStart(startDate);

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Cronograma de Parcelas</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.installmentsScroll}>
        {Array.from({ length: installmentsCount }).map((_, i) => {
          const installmentNum = i + 1;
          const isPaid = installmentNum <= installmentsPaid;
          const dueDay = toIsoDay(addMonthsClamped(baseStart, installmentNum));

          return (
            <View
              key={i}
              style={[
                styles.installmentCard,
                {
                  backgroundColor: isPaid ? colors.income + "10" : colors.card,
                  borderColor: isPaid ? colors.income : colors.border,
                },
              ]}
            >
              <View style={styles.installmentHeader}>
                <Text style={[styles.installmentNum, { color: colors.mutedForeground }]}>#{installmentNum}</Text>
                {isPaid && <Feather name="check-circle" size={12} color={colors.income} />}
              </View>
              <Text style={[styles.installmentValue, { color: colors.foreground }]}>
                {formatCurrency(installmentValue)}
              </Text>
              <Text style={[styles.installmentDate, { color: colors.mutedForeground }]}>
                {formatDate(dueDay)}
              </Text>
              <Text style={[styles.installmentStatus, { color: isPaid ? colors.income : colors.accent }]}>
                {isPaid ? "Paga" : "Pendente"}
              </Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 16, marginTop: 10 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold" },
  installmentsScroll: { gap: 12, paddingRight: 20 },
  installmentCard: { width: 130, padding: 12, borderRadius: 16, borderWidth: 1, gap: 4 },
  installmentHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  installmentNum: { fontSize: 10, fontFamily: "Inter_700Bold" },
  installmentValue: { fontSize: 14, fontFamily: "Inter_700Bold" },
  installmentDate: { fontSize: 11, fontFamily: "Inter_500Medium" },
  installmentStatus: { fontSize: 10, fontFamily: "Inter_700Bold", textTransform: "uppercase", marginTop: 4 },
});
