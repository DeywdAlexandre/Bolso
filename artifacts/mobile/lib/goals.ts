import { isoDayOf } from "./format";
import { roundMoney } from "./money";
import type { Goal, GoalDeposit, Transaction } from "./types";

export const GOAL_RATE_PRESETS = {
  none: { label: "Sem rendimento", monthlyRate: 0 },
  poupanca: { label: "Poupança", monthlyRate: 0.5 },
  cdi_100: { label: "100% CDI", monthlyRate: 0.9 },
} as const;

export type GoalTemplate = {
  id: string;
  label: string;
  name: string;
  icon: string;
  color: string;
  type: Goal["type"];
  defaultMonths: number;
  defaultTarget?: number;
  defaultMonthly?: number;
  /** Se definido, usa N vezes a média real de despesas mensais do usuário. */
  expenseMultiplier?: number;
  yieldRate: number;
};

export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    id: "emergency",
    label: "Reserva 6m",
    name: "Reserva de Emergência",
    icon: "🛡️",
    color: "#22C55E",
    type: "target_value",
    defaultMonths: 12,
    expenseMultiplier: 6,
    yieldRate: 0.9,
  },
  {
    id: "travel",
    label: "Viagem",
    name: "Viagem dos Sonhos",
    icon: "✈️",
    color: "#3B82F6",
    type: "target_value",
    defaultMonths: 12,
    defaultTarget: 6000,
    yieldRate: 0.9,
  },
  {
    id: "car",
    label: "Carro",
    name: "Troca de Carro",
    icon: "🚗",
    color: "#F59E0B",
    type: "target_value",
    defaultMonths: 24,
    defaultTarget: 30000,
    yieldRate: 0.9,
  },
  {
    id: "house",
    label: "Imóvel",
    name: "Entrada do Imóvel",
    icon: "🏠",
    color: "#8B5CF6",
    type: "target_value",
    defaultMonths: 36,
    defaultTarget: 50000,
    yieldRate: 0.9,
  },
  {
    id: "habit",
    label: "Investir/mês",
    name: "Patrimônio Mensal",
    icon: "💰",
    color: "#06B6D4",
    type: "monthly_habit",
    defaultMonths: 60,
    defaultMonthly: 500,
    yieldRate: 0.9,
  },
];

export type GoalMilestone = {
  percent: 25 | 50 | 75 | 100;
  reached: boolean;
};

export type GoalSummary = {
  currentAmount: number;
  totalDeposited: number;
  totalWithdrawn: number;
  netContributed: number;
  totalYieldEarned: number;
  progress: number; // 0..1
  progressPct: number; // 0..100
  isCompleted: boolean;
  remainingAmount: number;
  remainingMonths: number;
  suggestedMonthlyDeposit: number;
  projection1y: number;
  projection2y: number;
  projection5y: number;
  projection10y: number;
  milestones: GoalMilestone[];
};

/** Valor futuro de um saldo inicial `pv` + aportes mensais `pmt` a taxa mensal `monthlyPct` (%) por `months` meses. */
export function futureValue(pv: number, pmt: number, monthlyPct: number, months: number): number {
  const n = Math.max(0, months);
  const r = Math.max(0, monthlyPct) / 100;
  if (n === 0) return roundMoney(pv);
  if (r <= 0) return roundMoney(pv + pmt * n);
  const growth = Math.pow(1 + r, n);
  return roundMoney(pv * growth + pmt * ((growth - 1) / r));
}

/** Aporte mensal necessário para sair de `pv` até `fv` em `months` meses a taxa mensal `monthlyPct` (%). */
export function requiredMonthlyDeposit(pv: number, fv: number, monthlyPct: number, months: number): number {
  const n = Math.max(1, months);
  if (fv <= pv) return 0;
  const r = Math.max(0, monthlyPct) / 100;
  if (r <= 0) return roundMoney((fv - pv) / n);
  const growth = Math.pow(1 + r, n);
  const pvFuture = pv * growth;
  if (pvFuture >= fv) return 0;
  return roundMoney(((fv - pvFuture) * r) / (growth - 1));
}

/** Quantos meses faltam para alcançar `targetAmount` partindo de `pv` com aporte mensal `pmt` e taxa `monthlyPct` (%). */
export function monthsToReachTarget(
  pv: number,
  targetAmount: number,
  pmt: number,
  monthlyPct: number,
  maxMonths = 600,
): number | null {
  if (targetAmount <= pv) return 0;
  const r = Math.max(0, monthlyPct) / 100;
  if (pmt <= 0 && (r <= 0 || pv <= 0)) return null;

  let balance = pv;
  for (let m = 1; m <= maxMonths; m++) {
    balance = balance * (1 + r) + pmt;
    if (balance >= targetAmount - 0.005) return m;
  }
  return null;
}

/** Calcula indicadores, projeções e marcos de uma meta. */
export function computeGoalSummary(
  goal: Goal,
  allDeposits: GoalDeposit[],
  now: Date = new Date(),
): GoalSummary {
  const deposits = allDeposits.filter((d) => d.goalId === goal.id);
  const totalDeposited = roundMoney(
    deposits.filter((d) => d.type === "deposit").reduce((acc, d) => acc + d.amount, 0),
  );
  const totalWithdrawn = roundMoney(
    deposits.filter((d) => d.type === "withdraw").reduce((acc, d) => acc + d.amount, 0),
  );
  const totalYieldEarned = roundMoney(
    deposits.filter((d) => d.type === "yield").reduce((acc, d) => acc + d.amount, 0),
  );
  const netContributed = roundMoney(Math.max(0, totalDeposited - totalWithdrawn));
  const currentAmount = roundMoney(Math.max(0, goal.currentAmount || 0));
  const ratePct = goal.isYielding ? Math.max(0, goal.estimatedYield || 0) : 0;

  let remainingMonths = 12;
  if (goal.targetDate) {
    const target = new Date(goal.targetDate);
    if (!Number.isNaN(target.getTime())) {
      const diff = target.getTime() - now.getTime();
      remainingMonths = Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24 * 30.44)));
    }
  }

  const target = goal.targetAmount || 0;
  const isTargetGoal = goal.type === "target_value" && target > 0;
  const progress = isTargetGoal ? Math.min(1, currentAmount / target) : 0;
  const progressPct = Math.round(progress * 100);
  const isCompleted = isTargetGoal && currentAmount >= target;
  const remainingAmount = isTargetGoal ? roundMoney(Math.max(0, target - currentAmount)) : 0;

  const suggestedMonthlyDeposit = isTargetGoal
    ? requiredMonthlyDeposit(currentAmount, target, ratePct, remainingMonths)
    : roundMoney(goal.monthlyAmount || 0);

  const pmtForProj = goal.type === "monthly_habit" ? goal.monthlyAmount || 0 : suggestedMonthlyDeposit;

  const milestones: GoalMilestone[] = ([25, 50, 75, 100] as const).map((percent) => ({
    percent,
    reached: isTargetGoal && progressPct >= percent,
  }));

  return {
    currentAmount,
    totalDeposited,
    totalWithdrawn,
    netContributed,
    totalYieldEarned,
    progress,
    progressPct,
    isCompleted,
    remainingAmount,
    remainingMonths,
    suggestedMonthlyDeposit,
    projection1y: futureValue(currentAmount, pmtForProj, ratePct, 12),
    projection2y: futureValue(currentAmount, pmtForProj, ratePct, 24),
    projection5y: futureValue(currentAmount, pmtForProj, ratePct, 60),
    projection10y: futureValue(currentAmount, pmtForProj, ratePct, 120),
    milestones,
  };
}

export type ExtraContributionSimulation = {
  baseMonthly: number;
  boostedMonthly: number;
  baseMonths: number | null;
  boostedMonths: number | null;
  monthsSaved: number;
  extraIn1y: number;
  extraIn5y: number;
};

/** Simula o impacto de guardar `extraMonthly` a mais todos os meses. */
export function simulateExtraContribution(
  goal: Goal,
  baseMonthly: number,
  extraMonthly: number,
): ExtraContributionSimulation {
  const pv = Math.max(0, goal.currentAmount || 0);
  const ratePct = goal.isYielding ? Math.max(0, goal.estimatedYield || 0) : 0;
  const base = Math.max(0, baseMonthly);
  const boosted = roundMoney(base + Math.max(0, extraMonthly));

  const target = goal.targetAmount || 0;
  const baseMonths = target > 0 ? monthsToReachTarget(pv, target, base, ratePct) : null;
  const boostedMonths = target > 0 ? monthsToReachTarget(pv, target, boosted, ratePct) : null;
  const monthsSaved =
    baseMonths != null && boostedMonths != null ? Math.max(0, baseMonths - boostedMonths) : 0;

  const extraIn1y = roundMoney(futureValue(pv, boosted, ratePct, 12) - futureValue(pv, base, ratePct, 12));
  const extraIn5y = roundMoney(futureValue(pv, boosted, ratePct, 60) - futureValue(pv, base, ratePct, 60));

  return {
    baseMonthly: roundMoney(base),
    boostedMonthly: boosted,
    baseMonths,
    boostedMonths,
    monthsSaved,
    extraIn1y,
    extraIn5y,
  };
}

/**
 * Estima o valor ideal da reserva de emergência com base na média real de despesas mensais
 * dos últimos meses registrados (ignorando aportes em metas/savings).
 */
export function estimateEmergencyFundTarget(
  transactions: Transaction[],
  monthsMultiplier = 6,
  now: Date = new Date(),
): { monthlyAverage: number; targetAmount: number; monthsSampled: number } {
  const cutoffYear = now.getFullYear();
  const cutoffMonth = now.getMonth() + 1;
  const byMonth = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type !== "expense") continue;
    if (tx.categoryId === "savings") continue;
    const dayStr = isoDayOf(tx.date);
    const [year, month] = dayStr.split("-").map(Number);
    if (!year || !month) continue;
    const monthsAgo = (cutoffYear - year) * 12 + (cutoffMonth - month);
    if (monthsAgo < 0 || monthsAgo > 5) continue;
    const key = `${year}-${String(month).padStart(2, "0")}`;
    byMonth.set(key, (byMonth.get(key) ?? 0) + tx.amount);
  }

  const values = Array.from(byMonth.values()).filter((v) => v > 0);
  if (values.length === 0) {
    return { monthlyAverage: 0, targetAmount: 0, monthsSampled: 0 };
  }

  const recent = values.slice(-3);
  const monthlyAverage = roundMoney(recent.reduce((a, b) => a + b, 0) / recent.length);
  return {
    monthlyAverage,
    targetAmount: roundMoney(monthlyAverage * Math.max(1, monthsMultiplier)),
    monthsSampled: recent.length,
  };
}
