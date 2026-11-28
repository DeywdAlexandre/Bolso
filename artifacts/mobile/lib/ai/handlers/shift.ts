import { parsePaymentMethod, resolveCashAccount } from "../../accounts";
import { toIsoDay } from "../../format";
import { roundMoney } from "../../money";
import { findShiftConflicts, monthInsights } from "../../shifts";
import type { Account, PaymentMethod, Shift, ShiftRule, ShiftTemplate, Transaction } from "../../types";

export function buildShiftHandlers(deps: {
  shifts: Shift[];
  shiftRules: ShiftRule[];
  shiftTemplates?: ShiftTemplate[];
  accounts?: Account[];
  defaultAccountId?: string;
  addShift: (s: Omit<Shift, "id" | "createdAt">) => Promise<Shift>;
  updateShift: (id: string, patch: Partial<Shift>) => Promise<void>;
  removeShift?: (id: string) => Promise<void>;
  addShiftRule: (r: Omit<ShiftRule, "id" | "createdAt">) => Promise<ShiftRule>;
  removeShiftRule?: (id: string) => Promise<void>;
  generateShiftsFromRule: (ruleId: string, limitMonths?: number) => Promise<number>;
  addTransaction: (t: Omit<Transaction, "id" | "createdAt">) => Promise<Transaction>;
  removeTransaction: (id: string) => Promise<void>;
}) {
  const resolvePayAccount = (account?: string, method?: string) => {
    const where = resolveCashAccount(deps.accounts ?? [], account, deps.defaultAccountId);
    if (where.error) return { error: where.error };
    let paymentMethod: PaymentMethod | undefined;
    if (method?.trim()) {
      paymentMethod = parsePaymentMethod(method);
      if (!paymentMethod) return { error: `Forma de pagamento "${method}" inválida.` };
    }
    return { accountId: where.accountId, paymentMethod };
  };

  return {
    list_shifts: async (args: { type?: "ordinary" | "extra" | "all"; month?: number; year?: number }) => {
      const type = args.type || "all";
      const now = new Date();
      const month = args.month || now.getMonth() + 1;
      const year = args.year || now.getFullYear();

      const monthStr = String(month).padStart(2, "0");
      const prefix = `${year}-${monthStr}`;

      const filtered = deps.shifts.filter((s) => {
        const matchesDate = s.date.startsWith(prefix);
        const matchesType = type === "all" || s.type === type;
        return matchesDate && matchesType;
      });

      filtered.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

      const stats = {
        totalShifts: filtered.length,
        ordinaryCount: filtered.filter((s) => s.type === "ordinary").length,
        extraCount: filtered.filter((s) => s.type === "extra").length,
        estimatedRevenue: filtered.reduce((acc, s) => acc + (s.type === "extra" ? s.value || 0 : 0), 0),
        receivedRevenue: filtered.reduce((acc, s) => acc + (s.type === "extra" && s.isPaid ? s.value || 0 : 0), 0),
      };

      const insights = monthInsights(deps.shifts, year, month - 1);

      return {
        success: true,
        month: prefix,
        stats,
        insights,
        shifts: filtered.map((s) => ({
          id: s.id,
          name: s.name,
          location: s.location,
          notes: s.notes,
          expectedPayDate: s.expectedPayDate,
          type: s.type === "ordinary" ? "Ordinário" : "Extra",
          date: s.date,
          time: `${s.startTime} - ${s.endTime}`,
          value: s.value,
          isPaid: !!s.isPaid,
        })),
      };
    },

    get_shift_insights: async (args: { month?: number; year?: number }) => {
      const now = new Date();
      const month = args.month || now.getMonth() + 1;
      const year = args.year || now.getFullYear();
      const insights = monthInsights(deps.shifts, year, month - 1);
      return {
        success: true,
        month: `${year}-${String(month).padStart(2, "0")}`,
        insights,
      };
    },

    list_shift_rules: async () => {
      return {
        success: true,
        rules: deps.shiftRules.map((r) => ({
          id: r.id,
          name: r.name,
          location: r.location,
          type: r.type,
          value: r.value,
          recurrenceType: r.recurrenceType,
          startDate: r.startDate,
          workHours: r.workHours,
          offHours: r.offHours,
          weekDays: r.weekDays,
          time: `${r.startTime} - ${r.endTime}`,
        })),
        templates: (deps.shiftTemplates ?? []).map((t) => ({
          id: t.id,
          name: t.name,
          location: t.location,
          type: t.type,
          value: t.value,
          time: `${t.startTime} - ${t.endTime}`,
        })),
      };
    },

    manage_shift_rule: async (args: { ruleName: string; action: "extend" | "delete"; months?: number }) => {
      const q = (args.ruleName ?? "").trim().toLowerCase();
      const rule = deps.shiftRules.find((r) => r.name.toLowerCase().includes(q));
      if (!rule) {
        return {
          success: false,
          error: `Regra "${args.ruleName}" não encontrada.`,
          availableRules: deps.shiftRules.map((r) => r.name),
        };
      }
      if (args.action === "delete") {
        if (!deps.removeShiftRule) return { success: false, error: "Exclusão de regra não configurada." };
        await deps.removeShiftRule(rule.id);
        return { success: true, action: "deleted", ruleName: rule.name };
      }
      const months = Math.max(1, Math.min(24, Math.round(args.months ?? 6)));
      const created = await deps.generateShiftsFromRule(rule.id, months);
      return {
        success: true,
        action: "extended",
        ruleName: rule.name,
        months,
        generated: created,
      };
    },

    add_shift_rule: async (args: {
      name: string;
      type: "ordinary" | "extra";
      value?: number;
      location?: string;
      recurrenceType: "rotative" | "weekly";
      startDate: string;
      workHours?: number;
      offHours?: number;
      weekDays?: number[];
      startTime: string;
      endTime: string;
    }) => {
      const rule = await deps.addShiftRule({
        name: args.name,
        type: args.type,
        value: args.value,
        location: args.location?.trim() || undefined,
        recurrenceType: args.recurrenceType,
        startDate: args.startDate,
        workHours: args.workHours,
        offHours: args.offHours,
        weekDays: args.weekDays,
        startTime: args.startTime,
        endTime: args.endTime,
        color: "#3b82f6",
      });

      const created = await deps.generateShiftsFromRule(rule.id, 3);

      return {
        success: true,
        message: `Escala recorrente '${rule.name}' criada com sucesso! ${created} plantões foram agendados até os próximos 3 meses.`,
        generated: created,
        rule,
      };
    },

    add_shift_single: async (args: {
      name: string;
      type: "ordinary" | "extra";
      value?: number;
      location?: string;
      notes?: string;
      expectedPayDate?: string;
      date: string;
      startTime: string;
      endTime: string;
    }) => {
      const conflicts = findShiftConflicts(deps.shifts, {
        date: args.date,
        startTime: args.startTime,
        endTime: args.endTime,
      });

      const shift = await deps.addShift({
        name: args.name,
        type: args.type,
        value: args.value,
        location: args.location?.trim() || undefined,
        notes: args.notes?.trim() || undefined,
        expectedPayDate: args.expectedPayDate,
        date: args.date,
        startTime: args.startTime,
        endTime: args.endTime,
        isPaid: false,
      });

      return {
        success: true,
        message: `Plantão avulso '${shift.name}' agendado para o dia ${shift.date}.`,
        conflicts: conflicts.map((c) => ({ name: c.name, date: c.date, time: `${c.startTime} - ${c.endTime}` })),
        shift,
      };
    },

    update_shift: async (args: {
      id?: string;
      shiftDate?: string;
      shiftName?: string;
      newName?: string;
      newDate?: string;
      startTime?: string;
      endTime?: string;
      type?: "ordinary" | "extra";
      value?: number;
      location?: string;
      notes?: string;
      expectedPayDate?: string;
    }) => {
      const shift = args.id
        ? deps.shifts.find((s) => s.id === args.id)
        : deps.shifts.find(
            (s) =>
              (!args.shiftDate || s.date === args.shiftDate) &&
              (!args.shiftName || s.name.toLowerCase().includes(args.shiftName.toLowerCase())),
          );
      if (!shift) {
        return { success: false, error: "Plantão não encontrado. Informe a data (shiftDate) e o nome (shiftName)." };
      }

      const patch: Partial<Shift> = {};
      if (args.newName?.trim()) patch.name = args.newName.trim();
      if (args.newDate) patch.date = args.newDate;
      if (args.startTime) patch.startTime = args.startTime;
      if (args.endTime) patch.endTime = args.endTime;
      if (args.type) patch.type = args.type;
      if (args.value !== undefined) patch.value = args.value;
      if (args.location !== undefined) patch.location = args.location.trim() || undefined;
      if (args.notes !== undefined) patch.notes = args.notes.trim() || undefined;
      if (args.expectedPayDate !== undefined) patch.expectedPayDate = args.expectedPayDate || undefined;

      const conflicts = findShiftConflicts(
        deps.shifts.filter((s) => s.id !== shift.id),
        {
          date: patch.date ?? shift.date,
          startTime: patch.startTime ?? shift.startTime,
          endTime: patch.endTime ?? shift.endTime,
        },
      );

      await deps.updateShift(shift.id, patch);
      return {
        success: true,
        shift: { ...shift, ...patch },
        conflicts: conflicts.map((c) => ({ name: c.name, date: c.date, time: `${c.startTime} - ${c.endTime}` })),
      };
    },

    remove_shift: async (args: { id?: string; shiftDate?: string; shiftName?: string }) => {
      if (!deps.removeShift) return { success: false, error: "Exclusão de plantão não configurada." };
      const shift = args.id
        ? deps.shifts.find((s) => s.id === args.id)
        : deps.shifts.find(
            (s) =>
              (!args.shiftDate || s.date === args.shiftDate) &&
              (!args.shiftName || s.name.toLowerCase().includes(args.shiftName.toLowerCase())),
          );
      if (!shift) {
        return { success: false, error: "Plantão não encontrado. Informe shiftDate e shiftName." };
      }
      if (shift.transactionId) {
        const siblings = deps.shifts.filter((s) => s.id !== shift.id && s.transactionId === shift.transactionId);
        if (siblings.length === 0) {
          await deps.removeTransaction(shift.transactionId);
        }
      }
      await deps.removeShift(shift.id);
      return { success: true, removed: { name: shift.name, date: shift.date } };
    },

    toggle_shift_paid: async (args: {
      shiftDate: string;
      shiftName: string;
      account?: string;
      paymentMethod?: string;
    }) => {
      const shift = deps.shifts.find(
        (s) => s.date === args.shiftDate && s.name.toLowerCase().includes(args.shiftName.toLowerCase()),
      );
      if (!shift) {
        return {
          success: false,
          error: `Plantão '${args.shiftName}' não encontrado no dia ${args.shiftDate}.`,
        };
      }

      if (shift.type !== "extra") {
        return {
          success: false,
          error: "Apenas plantões do tipo 'Extra' (remunerados) podem ser marcados como recebidos.",
        };
      }

      const nextPaidState = !shift.isPaid;

      if (nextPaidState) {
        const pay = resolvePayAccount(args.account, args.paymentMethod);
        if ("error" in pay) return { success: false, error: pay.error };
        const tx = await deps.addTransaction({
          type: "income",
          amount: shift.value || 0,
          categoryId: "cat_salary",
          description: `Escala Extra: ${shift.name}`,
          date: shift.date + "T12:00:00.000Z",
          accountId: pay.accountId,
          paymentMethod: pay.paymentMethod,
        });
        await deps.updateShift(shift.id, { isPaid: true, transactionId: tx.id });
      } else {
        if (shift.transactionId) {
          await deps.removeTransaction(shift.transactionId);
        }
        await deps.updateShift(shift.id, { isPaid: false, transactionId: undefined });
      }

      return {
        success: true,
        message: `Plantão '${shift.name}' do dia ${shift.date} marcado como ${nextPaidState ? "recebido (lançado no extrato)" : "pendente de recebimento"}.`,
        shift: { ...shift, isPaid: nextPaidState },
      };
    },

    receive_shifts_batch: async (args: {
      month?: number;
      year?: number;
      locationOrName?: string;
      account?: string;
      paymentMethod?: string;
      singleTransaction?: boolean;
    }) => {
      const todayStr = toIsoDay(new Date());
      const prefix =
        args.month && args.year
          ? `${args.year}-${String(args.month).padStart(2, "0")}`
          : args.month
            ? `${new Date().getFullYear()}-${String(args.month).padStart(2, "0")}`
            : undefined;
      const q = args.locationOrName?.trim().toLowerCase();

      const targets = deps.shifts.filter((s) => {
        if (s.type !== "extra" || s.isPaid) return false;
        if (prefix && !s.date.startsWith(prefix)) return false;
        if (!prefix && s.date > todayStr) return false;
        if (q) {
          const hay = `${s.name} ${s.location ?? ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (targets.length === 0) {
        return { success: false, error: "Nenhum plantão extra pendente encontrado para esses critérios." };
      }

      const pay = resolvePayAccount(args.account, args.paymentMethod);
      if ("error" in pay) return { success: false, error: pay.error };

      const totalAmount = roundMoney(targets.reduce((sum, s) => sum + (s.value || 0), 0));
      const txDate = todayStr + "T12:00:00.000Z";

      if (args.singleTransaction !== false && targets.length > 1) {
        const tx = await deps.addTransaction({
          type: "income",
          amount: totalAmount,
          categoryId: "cat_salary",
          description: `Escala Extra (${targets.length} plantões)`,
          date: txDate,
          accountId: pay.accountId,
          paymentMethod: pay.paymentMethod,
        });
        for (const s of targets) {
          await deps.updateShift(s.id, { isPaid: true, transactionId: tx.id });
        }
      } else {
        for (const s of targets) {
          const tx = await deps.addTransaction({
            type: "income",
            amount: s.value || 0,
            categoryId: "cat_salary",
            description: `Escala Extra: ${s.name}`,
            date: txDate,
            accountId: pay.accountId,
            paymentMethod: pay.paymentMethod,
          });
          await deps.updateShift(s.id, { isPaid: true, transactionId: tx.id });
        }
      }

      return {
        success: true,
        count: targets.length,
        totalReceived: totalAmount,
        shifts: targets.map((s) => ({ name: s.name, date: s.date, value: s.value || 0 })),
      };
    },
  };
}
