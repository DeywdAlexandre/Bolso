import { useMemo, useState, useEffect } from "react";
import { LayoutAnimation, Platform, UIManager } from "react-native";
import { useAppData } from "@/contexts/AppDataContext";
import { nextDue } from "@/lib/loanDue";
import type { LoanContact } from "@/lib/types";

export type LoanContactFilter = "all" | "overdue" | "to_receive" | "to_pay" | "settled";

export type LoanContactSummary = {
  contact: LoanContact;
  toReceive: number;
  toPay: number;
  activeCount: number;
  totalCount: number;
  overdueCount: number;
  nextDueDate: string | null;
};

export function useLoansDashboard() {
  const { loanContacts, loans, loanPayments } = useAppData();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<LoanContactFilter>("all");
  const [isExpanded, setIsExpanded] = useState(false);

  // Ativar LayoutAnimation no Android
  useEffect(() => {
    if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  const toggleExpand = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setIsExpanded(!isExpanded);
  };

  // Cálculos de Resumo
  const stats = useMemo(() => {
    let toReceive = 0;
    let toPay = 0;
    
    // Indicadores detalhados
    let monthlyProjection = 0;
    let interestToReceiveTotal = 0;
    let interestToReceivePending = 0;
    let interestToPayTotal = 0;
    let interestToPayPending = 0;
    let installmentsToReceiveTotal = 0;
    let installmentsToReceiveRemaining = 0;
    let installmentsToPayTotal = 0;
    let installmentsToPayRemaining = 0;

    loans.forEach((l) => {
      if (l.status === "active") {
        const payments = loanPayments.filter((p) => p.loanId === l.id);
        const paidPrincipal = payments.reduce((s, p) => s + p.principalPaid, 0);
        const paidInterest = payments.reduce((s, p) => s + p.interestPaid, 0);
        const totalPaid = paidPrincipal + paidInterest;
        
        const isLend = l.direction === "lend";
        const isMonthly = l.type === "monthly_interest";
        const remainingPrincipal = l.principalAmount - paidPrincipal;
        
        // Cálculo de Juros e Totais
        const contractedInterest = (l.principalAmount * l.interestRate) / 100;
        const totalContractedValue = l.principalAmount + contractedInterest;
        
        // Juros pendentes para Mensal considera o juros do saldo atual
        const currentPendingInterest = isMonthly 
          ? (remainingPrincipal * l.interestRate) / 100 
          : Math.max(0, contractedInterest - paidInterest);

        const currentMonthlyValue = isMonthly 
          ? currentPendingInterest 
          : (totalContractedValue / (l.installmentsCount || 1));

        const remainingTotal = Math.max(0, totalContractedValue - totalPaid);

        if (isLend) {
          toReceive += remainingPrincipal + currentPendingInterest;
          monthlyProjection += currentMonthlyValue;
          
          interestToReceiveTotal += isMonthly ? (paidInterest + currentPendingInterest) : contractedInterest;
          interestToReceivePending += currentPendingInterest;
          
          if (!isMonthly) {
            installmentsToReceiveTotal += totalContractedValue;
            installmentsToReceiveRemaining += remainingTotal;
          }
        } else {
          toPay += remainingPrincipal + currentPendingInterest;
          monthlyProjection -= currentMonthlyValue; // Saída de caixa reduz a projeção líquida
          
          interestToPayTotal += isMonthly ? (paidInterest + currentPendingInterest) : contractedInterest;
          interestToPayPending += currentPendingInterest;

          if (!isMonthly) {
            installmentsToPayTotal += totalContractedValue;
            installmentsToPayRemaining += remainingTotal;
          }
        }
      }
    });

    const netBalance = toReceive - toPay;
    const netInterestProfit = interestToReceivePending - interestToPayPending;

    return { 
      toReceive, 
      toPay, 
      monthlyProjection,
      interestToReceiveTotal,
      interestToReceivePending,
      interestToPayTotal,
      interestToPayPending,
      installmentsToReceiveTotal,
      installmentsToReceiveRemaining,
      installmentsToPayTotal,
      installmentsToPayRemaining,
      netBalance,
      netInterestProfit
    };
  }, [loans, loanPayments]);

  const contactSummaries = useMemo<LoanContactSummary[]>(() => {
    const today = new Date();
    return loanContacts.map((contact) => {
      const contactLoans = loans.filter((l) => l.contactId === contact.id);
      let toReceive = 0;
      let toPay = 0;
      let activeCount = 0;
      let overdueCount = 0;
      let nextDueDate: string | null = null;

      for (const l of contactLoans) {
        if (l.status !== "active") continue;
        activeCount++;
        const payments = loanPayments.filter((p) => p.loanId === l.id);
        const paidPrincipal = payments.reduce((s, p) => s + p.principalPaid, 0);
        const paidInterest = payments.reduce((s, p) => s + p.interestPaid, 0);
        const remainingPrincipal = Math.max(0, l.principalAmount - paidPrincipal);
        const isMonthly = l.type === "monthly_interest";
        const contractedInterest = (l.principalAmount * l.interestRate) / 100;
        const currentPendingInterest = isMonthly
          ? (remainingPrincipal * l.interestRate) / 100
          : Math.max(0, contractedInterest - paidInterest);
        const remaining = remainingPrincipal + currentPendingInterest;

        if (l.direction === "lend") toReceive += remaining;
        else toPay += remaining;

        const due = nextDue(l, payments, today);
        if (due) {
          if (due.status === "overdue") overdueCount++;
          if (!nextDueDate || due.dueDate < nextDueDate) {
            nextDueDate = due.dueDate;
          }
        }
      }

      return {
        contact,
        toReceive,
        toPay,
        activeCount,
        totalCount: contactLoans.length,
        overdueCount,
        nextDueDate,
      };
    });
  }, [loanContacts, loans, loanPayments]);

  const filterCounts = useMemo(() => {
    let overdue = 0;
    let to_receive = 0;
    let to_pay = 0;
    let settled = 0;
    for (const s of contactSummaries) {
      if (s.overdueCount > 0) overdue++;
      if (s.toReceive > 0.01) to_receive++;
      if (s.toPay > 0.01) to_pay++;
      if (s.totalCount > 0 && s.activeCount === 0) settled++;
    }
    return {
      all: contactSummaries.length,
      overdue,
      to_receive,
      to_pay,
      settled,
    };
  }, [contactSummaries]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contactSummaries
      .filter((s) => {
        if (q && !s.contact.name.toLowerCase().includes(q)) return false;
        if (filter === "overdue") return s.overdueCount > 0;
        if (filter === "to_receive") return s.toReceive > 0.01;
        if (filter === "to_pay") return s.toPay > 0.01;
        if (filter === "settled") return s.totalCount > 0 && s.activeCount === 0;
        return true;
      })
      .sort((a, b) => {
        if (a.overdueCount !== b.overdueCount) return b.overdueCount - a.overdueCount;
        const aActive = a.toReceive + a.toPay;
        const bActive = b.toReceive + b.toPay;
        if ((aActive > 0) !== (bActive > 0)) return bActive > 0 ? 1 : -1;
        return a.contact.name.localeCompare(b.contact.name, "pt-BR");
      });
  }, [contactSummaries, search, filter]);

  return {
    search,
    setSearch,
    filter,
    setFilter,
    filterCounts,
    isExpanded,
    toggleExpand,
    stats,
    filteredContacts,
  };
}
