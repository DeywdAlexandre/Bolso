import { useMemo, useRef, useState } from "react";
import { Animated } from "react-native";
import { useAppData } from "@/contexts/AppDataContext";
import type { Period } from "@/components/PeriodSelector";
import { splitRecentTransactions } from "@/lib/accounts";
import { getRecentTransactions } from "@/lib/format";
import { isRecurringAppliedInMonth } from "@/lib/recurring";

export function useDashboard() {
  const {
    transactions,
    categories,
    recurring,
    goals,
    userName,
    ready,
    applyRecurring,
    balances,
    accounts,
  } = useAppData();

  const scrollY = useRef(new Animated.Value(0)).current;

  const now = new Date();
  const [period, setPeriod] = useState<Period>({
    mode: "month",
    month: now.getMonth(),
    year: now.getFullYear(),
  });

  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      const datePart = t.date.split("T")[0];
      const [year, month] = datePart.split("-").map(Number);
      
      if (period.mode === "month") {
        return (month - 1) === period.month && year === period.year;
      }
      return year === period.year;
    });
  }, [transactions, period]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of filtered) {
      if (t.type === "income") income += t.amount;
      else expense += t.amount;
    }

    return { 
      income, 
      expense, 
      balance: income - expense,
      globalBalance: balances.total,
    };
  }, [filtered, balances.total]);

  const savedAmount = useMemo(() => {
    return goals.reduce((acc, g) => acc + g.currentAmount, 0);
  }, [goals]);

  const upcoming = useMemo(() => {
    const now = new Date();
    const month = now.getMonth();
    const year = now.getFullYear();
    
    return recurring
      .filter((r) => r.active && !isRecurringAppliedInMonth(r, month, year))
      .sort((a, b) => a.dayOfMonth - b.dayOfMonth)
      .slice(0, 5);
  }, [recurring]);

  const recent = useMemo(() => {
    return getRecentTransactions(filtered, 6);
  }, [filtered]);

  const recentBySource = useMemo(() => {
    return splitRecentTransactions(filtered, accounts, 6);
  }, [filtered, accounts]);

  return {
    ready,
    userName,
    categories,
    period,
    setPeriod,
    scrollY,
    filtered,
    accounts,
    totals,
    savedAmount,
    upcoming,
    recent,
    recentAccount: recentBySource.account,
    recentCard: recentBySource.card,
    recentAccountTotal: recentBySource.accountTotal,
    recentCardTotal: recentBySource.cardTotal,
    applyRecurring,
  };
}
