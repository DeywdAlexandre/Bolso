import { Platform } from "react-native";

import { genId, toIsoDay } from "../format";
import { computeGoalYields } from "../goalYield";
import { buildNotificationPlan } from "../notificationPlan";
import { normalizeNotificationSettings } from "../notificationSettings";
import { syncNotifications } from "../notifications";
import { isRecurringAppliedInMonth } from "../recurring";
import { loadJson, saveJson, STORAGE_KEYS } from "../storage";
import type {
  Account,
  Category,
  CategoryBudget,
  Fueling,
  Goal,
  GoalDeposit,
  Loan,
  LoanContact,
  LoanPayment,
  OilChange,
  Recurring,
  Settings,
  Shift,
  Transaction,
  Vehicle,
  VehicleExpense,
  VehicleReminder,
} from "../types";

export const BACKGROUND_MAINTENANCE_TASK = "prisma-daily-maintenance";

/**
 * Executa a manutenção diária silenciosa:
 * 1) Aplica lançamentos fixos com `autoApply: true` que já venceram no mês;
 * 2) Credita rendimentos mensais pendentes das metas;
 * 3) Re-agenda notificações locais com os dados atualizados.
 */
export async function runBackgroundMaintenance(now: Date = new Date()): Promise<void> {
  const [
    transactions,
    recurring,
    goals,
    goalDeposits,
    shifts,
    loans,
    loanPayments,
    loanContacts,
    vehicles,
    fuelings,
    oilChanges,
    vehicleExpenses,
    vehicleReminders,
    budgets,
    categories,
    accounts,
    settings,
    rawNotifSettings,
  ] = await Promise.all([
    loadJson<Transaction[]>(STORAGE_KEYS.transactions, []),
    loadJson<Recurring[]>(STORAGE_KEYS.recurring, []),
    loadJson<Goal[]>(STORAGE_KEYS.goals, []),
    loadJson<GoalDeposit[]>(STORAGE_KEYS.goalDeposits, []),
    loadJson<Shift[]>(STORAGE_KEYS.shifts, []),
    loadJson<Loan[]>(STORAGE_KEYS.loans, []),
    loadJson<LoanPayment[]>(STORAGE_KEYS.loanPayments, []),
    loadJson<LoanContact[]>(STORAGE_KEYS.loanContacts, []),
    loadJson<Vehicle[]>(STORAGE_KEYS.vehicles, []),
    loadJson<Fueling[]>(STORAGE_KEYS.fuelings, []),
    loadJson<OilChange[]>(STORAGE_KEYS.oilChanges, []),
    loadJson<VehicleExpense[]>(STORAGE_KEYS.vehicleExpenses, []),
    loadJson<VehicleReminder[]>(STORAGE_KEYS.vehicleReminders, []),
    loadJson<CategoryBudget[]>(STORAGE_KEYS.budgets, []),
    loadJson<Category[]>(STORAGE_KEYS.categories, []),
    loadJson<Account[]>(STORAGE_KEYS.accounts, []),
    loadJson<Settings | null>(STORAGE_KEYS.settings, null),
    loadJson<unknown>(STORAGE_KEYS.notificationSettings, null),
  ]);

  let nextTxs = transactions;
  let nextRec = recurring;
  let txsChanged = false;
  let recChanged = false;

  const year = now.getFullYear();
  const month = now.getMonth();
  const todayDay = now.getDate();
  const nowIso = now.toISOString();

  // 1) Recorrências automáticas vencidas no mês
  const addedTxs: Transaction[] = [];
  nextRec = recurring.map((r) => {
    if (!r.active || !r.autoApply) return r;
    if (r.dayOfMonth > todayDay) return r;
    if (isRecurringAppliedInMonth(r, month, year)) return r;

    const lastDay = new Date(year, month + 1, 0).getDate();
    const clampedDay = Math.min(Math.max(1, r.dayOfMonth), lastDay);
    const txDate = new Date(year, month, clampedDay, 12, 0, 0).toISOString();
    addedTxs.push({
      id: genId(),
      type: r.type,
      amount: r.amount,
      categoryId: r.categoryId,
      description: r.description,
      date: txDate,
      accountId: r.accountId ?? settings?.defaultAccountId,
      paymentMethod: r.paymentMethod,
      createdAt: nowIso,
    });
    recChanged = true;
    txsChanged = true;
    return { ...r, lastApplied: toIsoDay(now) };
  });

  if (addedTxs.length > 0) {
    nextTxs = [...addedTxs, ...transactions];
  }
  if (txsChanged) await saveJson(STORAGE_KEYS.transactions, nextTxs);
  if (recChanged) await saveJson(STORAGE_KEYS.recurring, nextRec);

  // 2) Rendimentos pendentes de metas
  const { goals: updatedGoals, deposits: newYields } = computeGoalYields(goals, now);
  if (newYields.length > 0) {
    await Promise.all([
      saveJson(STORAGE_KEYS.goals, updatedGoals),
      saveJson(STORAGE_KEYS.goalDeposits, [...newYields, ...goalDeposits]),
    ]);
  }

  // 3) Re-agendar notificações locais
  const notifSettings = normalizeNotificationSettings(rawNotifSettings);
  const plan = buildNotificationPlan(
    {
      loans,
      loanPayments,
      loanContacts,
      recurring: nextRec,
      shifts,
      vehicles,
      fuelings,
      oilChanges,
      vehicleExpenses,
      vehicleReminders,
      accounts,
      transactions: nextTxs,
      budgets,
      categories,
    },
    notifSettings,
    now,
  );
  await syncNotifications(plan);
}

// Definição da tarefa em nível de módulo (requisito do expo-task-manager no Android/iOS).
if (Platform.OS !== "web") {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const TaskManager = require("expo-task-manager") as typeof import("expo-task-manager");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const BackgroundTask = require("expo-background-task") as typeof import("expo-background-task");

    if (!TaskManager.isTaskDefined(BACKGROUND_MAINTENANCE_TASK)) {
      TaskManager.defineTask(BACKGROUND_MAINTENANCE_TASK, async () => {
        try {
          await runBackgroundMaintenance(new Date());
          return BackgroundTask.BackgroundTaskResult.Success;
        } catch {
          return BackgroundTask.BackgroundTaskResult.Failed;
        }
      });
    }
  } catch {
    // Ambiente sem módulo nativo compilado
  }
}

/** Registra a tarefa periódica em segundo plano (intervalo mínimo ~12h no Android). */
export async function registerBackgroundMaintenance(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const TaskManager = require("expo-task-manager") as typeof import("expo-task-manager");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const BackgroundTask = require("expo-background-task") as typeof import("expo-background-task");

    const already = await TaskManager.isTaskRegisteredAsync(BACKGROUND_MAINTENANCE_TASK);
    if (already) return true;

    await BackgroundTask.registerTaskAsync(BACKGROUND_MAINTENANCE_TASK, {
      minimumInterval: 60 * 12, // 12 horas
    });
    return true;
  } catch {
    return false;
  }
}
