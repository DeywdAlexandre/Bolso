import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";
import { useSettings } from "@/contexts/SettingsContext";
import { useAppData } from "@/contexts/AppDataContext";

import { HomeHeader, useHomeHeaderHeights } from "@/components/home/HomeHeader";
import { ModulesStrip } from "@/components/home/ModulesStrip";
import { FinanceWidget } from "@/components/home/FinanceWidget";
import { AccountsWidget } from "@/components/home/AccountsWidget";
import { GoalsWidget } from "@/components/home/GoalsWidget";
import { VehiclesWidget } from "@/components/home/VehiclesWidget";
import { LoansWidget } from "@/components/home/LoansWidget";
import { ShiftsWidget } from "@/components/home/ShiftsWidget";
import { getRecentTransactions, toIsoDay } from "@/lib/format";
import { isWidgetVisible } from "@/lib/modules";

export default function HomeScreen() {
  const colors = useColors();
  const { settings } = useSettings();
  const {
    ready,
    transactions,
    categories,
    vehicles,
    fuelings,
    oilChanges,
    vehicleExpenses,
    vehicleReminders,
    loans,
    loanPayments,
    loanContacts,
    goals,
    shifts,
    shiftRules,
    shiftSwaps,
    balances,
  } = useAppData();

  const [showValue, setShowValue] = useState(true);
  const scrollY = useRef(new Animated.Value(0)).current;

  // 1. Visibilidade dos widgets da Home (todos visíveis por padrão; nunca esconde módulos do app)
  const hidden = settings.hiddenWidgets;
  const showFinance = isWidgetVisible("finance", hidden);
  const showVehicles = isWidgetVisible("vehicles", hidden);
  const showGoals = isWidgetVisible("goals", hidden);
  const showLoans = isWidgetVisible("loans", hidden);
  const showShifts = isWidgetVisible("shifts", hidden);
  const headerHeights = useHomeHeaderHeights(showFinance);

  const todayStr = toIsoDay(new Date()); // YYYY-MM-DD
  const recentTransactions = useMemo(
    () => getRecentTransactions(transactions, 2, todayStr),
    [transactions, todayStr]
  );

  if (!ready) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // 2. Cálculos consolidados para o Cabeçalho e Widgets
  const globalBalance = balances.total;
  const goalsTotal = goals.reduce((acc, g) => acc + (g.currentAmount || 0), 0);

  const [currYear, currMonth] = todayStr.split("-").map(Number);

  const monthTransactions = transactions.filter((tx) => {
    const [y, m] = tx.date.split("-").map(Number);
    return y === currYear && m === currMonth;
  });

  const incomeMonth = monthTransactions.reduce(
    (acc, tx) => acc + (tx.type === "income" ? tx.amount : 0),
    0
  );
  const expenseMonth = monthTransactions.reduce(
    (acc, tx) => acc + (tx.type === "expense" ? tx.amount : 0),
    0
  );

  const hasAnyWidget = showFinance || showVehicles || showGoals || showLoans || showShifts;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Cabeçalho Fixo */}
      <HomeHeader
        showValue={showValue}
        onToggleShowValue={() => setShowValue(!showValue)}
        scrollY={scrollY}
        balance={showFinance ? globalBalance : undefined}
        balanceLabel={balances.hasAccounts ? "Dinheiro em contas" : "Saldo geral"}
        canTransfer={balances.accounts.length >= 2}
      />

      {/* Widgets em Scroll */}
      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingTop: headerHeights.max + 20 }]}
        showsVerticalScrollIndicator={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
        scrollEventThrottle={16}
      >
        <View style={styles.widgetsContainer}>
          {/* Faixa rápida com todos os módulos */}
          <ModulesStrip />

          {/* Widget Finanças */}
          {showFinance && (
            <FinanceWidget
              globalBalance={globalBalance}
              incomeMonth={incomeMonth}
              expenseMonth={expenseMonth}
              recentTransactions={recentTransactions}
              categories={categories}
              showValue={showValue}
            />
          )}

          {/* Widget Contas e carteira */}
          {showFinance && <AccountsWidget balances={balances} showValue={showValue} />}

          {/* Widget Plantões */}
          {showShifts && (
            <ShiftsWidget
              shifts={shifts}
              shiftRules={shiftRules}
              shiftSwaps={shiftSwaps}
              showValue={showValue}
            />
          )}

          {/* Widget Veículos */}
          {showVehicles && (
            <VehiclesWidget
              vehicles={vehicles}
              fuelings={fuelings}
              oilChanges={oilChanges}
              vehicleExpenses={vehicleExpenses}
              vehicleReminders={vehicleReminders}
            />
          )}

          {/* Widget Metas */}
          {showGoals && (
            <GoalsWidget
              goals={goals}
              goalsTotal={goalsTotal}
              showValue={showValue}
            />
          )}

          {/* Widget Empréstimos */}
          {showLoans && (
            <LoansWidget
              loans={loans}
              loanPayments={loanPayments}
              loanContacts={loanContacts}
              showValue={showValue}
            />
          )}

          {/* Estado Vazio (caso todos os widgets estejam ocultos manualmente) */}
          {!hasAnyWidget && (
            <View style={[styles.emptyWidget, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.emptyWidgetTitle, { color: colors.foreground }]}>
                Nenhum widget ativo
              </Text>
              <Text style={[styles.emptyWidgetDesc, { color: colors.mutedForeground }]}>
                Vá em Ajustes &gt; Menu e Tela Inicial para reativar os resumos que deseja ver aqui.
              </Text>
            </View>
          )}
        </View>
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  widgetsContainer: {
    paddingHorizontal: 20,
    gap: 20,
  },
  emptyWidget: {
    padding: 24,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptyWidgetTitle: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  emptyWidgetDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 18,
  },
});
