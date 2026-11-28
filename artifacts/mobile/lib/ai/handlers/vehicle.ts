import { findAccount, parsePaymentMethod } from "../../accounts";
import { normalizeDateToNoonIso, toIsoDay } from "../../format";
import { computeFuelBreakdown, computeStationRanking } from "../../fuelComparison";
import type {
  Account,
  Category,
  FuelType,
  FuelUsed,
  Fueling,
  OilChange,
  PaymentMethod,
  TankStatus,
  Transaction,
  Vehicle,
  VehicleExpense,
  VehicleReminder,
  VehicleReminderKind,
} from "../../types";
import { reminderLabel, reminderStatus } from "../../vehicleReminders";
import { computeVehicleStats } from "../../vehicleStats";
import { buildVehicleStatsPayload } from "../vehiclePayload";
import type { AddVehicleExpenseArgs } from "../toolTypes";

export function buildVehicleHandlers(deps: {
  vehicles: Vehicle[];
  fuelings: Fueling[];
  oilChanges: OilChange[];
  vehicleExpenses: VehicleExpense[];
  vehicleReminders?: VehicleReminder[];
  accounts?: Account[];
  categories?: Category[];
  defaultAccountId?: string;
  addTransaction?: (t: Omit<Transaction, "id" | "createdAt">) => Promise<Transaction>;
  addVehicle?: (v: Omit<Vehicle, "id" | "createdAt">) => Promise<Vehicle>;
  addFueling: (f: Omit<Fueling, "id" | "createdAt">) => Promise<Fueling>;
  addOilChange: (o: Omit<OilChange, "id" | "createdAt">) => Promise<OilChange>;
  addVehicleExpense: (e: Omit<VehicleExpense, "id" | "createdAt">) => Promise<VehicleExpense>;
  addVehicleReminder?: (r: Omit<VehicleReminder, "id" | "createdAt">) => Promise<VehicleReminder>;
  updateVehicleReminder?: (id: string, patch: Partial<VehicleReminder>) => Promise<void>;
}) {
  const findVehicle = (query: string) =>
    deps.vehicles.find(
      (v) =>
        v.name.toLowerCase().includes(query.toLowerCase()) ||
        v.plate?.toLowerCase().includes(query.toLowerCase()),
    );

  const resolveExpenseAccount = (account?: string, method?: string) => {
    let accountId: string | undefined = deps.defaultAccountId;
    if (account?.trim() && deps.accounts) {
      const found = findAccount(deps.accounts, account);
      if (!found) {
        return { error: `Conta "${account}" não encontrada.` };
      }
      accountId = found.id;
    }
    const isCard = accountId && deps.accounts?.find((a) => a.id === accountId)?.kind === "card";
    let paymentMethod: PaymentMethod | undefined;
    if (isCard) {
      paymentMethod = "credit";
    } else if (method?.trim()) {
      paymentMethod = parsePaymentMethod(method);
      if (!paymentMethod) return { error: `Forma de pagamento "${method}" inválida.` };
    }
    return { accountId, paymentMethod };
  };

  const transportCategoryId = () =>
    deps.categories?.find((c) => c.id === "cat_transport")?.id ??
    deps.categories?.find((c) => c.type === "expense")?.id ??
    "cat_transport";

  return {
    async listVehicles() {
      const list = deps.vehicles.map((v) => ({
        id: v.id,
        name: v.name,
        plate: v.plate,
        year: v.year,
        fuelType: v.fuelType,
      }));
      return { vehicles: list };
    },

    async addVehicle(args: {
      name: string;
      plate?: string;
      year?: number;
      fuelType?: FuelType;
      initialOdometer?: number;
      tankCapacityLiters?: number;
      oilIntervalKm?: number;
    }) {
      if (!deps.addVehicle) return { ok: false, error: "Cadastro de veículos não configurado." };
      const name = args.name?.trim();
      if (!name) return { ok: false, error: "Informe o nome/modelo do veículo." };
      const vehicle = await deps.addVehicle({
        name,
        plate: args.plate?.trim().toUpperCase() || undefined,
        year: args.year,
        fuelType: args.fuelType ?? "flex",
        initialOdometer: args.initialOdometer,
        tankCapacityLiters: args.tankCapacityLiters,
        defaultOilIntervalKm: args.oilIntervalKm ?? 10000,
      });
      return { ok: true, vehicle };
    },

    async addFueling(args: {
      vehicleName: string;
      amount: number;
      liters: number;
      odometer: number;
      date?: string;
      tankStatus?: TankStatus;
      fuelUsed?: FuelUsed;
      station?: string;
      createTransaction?: boolean;
      account?: string;
      paymentMethod?: string;
    }) {
      const vehicle = findVehicle(args.vehicleName);
      if (!vehicle) return { ok: false, error: "Veículo não encontrado." };

      const isoDate = args.date ? normalizeDateToNoonIso(args.date) : new Date().toISOString();
      let expenseTransactionId: string | undefined;
      if (args.createTransaction !== false && deps.addTransaction && args.amount > 0) {
        const pay = resolveExpenseAccount(args.account, args.paymentMethod);
        if ("error" in pay) return { ok: false, error: pay.error };
        const tx = await deps.addTransaction({
          type: "expense",
          amount: args.amount,
          categoryId: transportCategoryId(),
          description: `Abastecimento · ${vehicle.name}`,
          date: isoDate,
          accountId: pay.accountId,
          paymentMethod: pay.paymentMethod,
        });
        expenseTransactionId = tx.id;
      }

      const fueling = await deps.addFueling({
        vehicleId: vehicle.id,
        liters: args.liters,
        pricePerLiter: args.liters > 0 ? args.amount / args.liters : 0,
        odometer: args.odometer,
        date: isoDate,
        totalCost: args.amount,
        tankStatus: args.tankStatus || "partial",
        fuelUsed: args.fuelUsed,
        station: args.station?.trim() || undefined,
        expenseTransactionId,
      });

      return { ok: true, fueling, linkedToStatement: !!expenseTransactionId };
    },

    async addOilChange(args: {
      vehicleName: string;
      odometer: number;
      nextChangeOdometer: number;
      date?: string;
    }) {
      const vehicle = findVehicle(args.vehicleName);
      if (!vehicle) return { ok: false, error: "Veículo não encontrado." };

      const oilChange = await deps.addOilChange({
        vehicleId: vehicle.id,
        odometer: args.odometer,
        nextChangeKm: args.nextChangeOdometer,
        date: args.date ? normalizeDateToNoonIso(args.date) : new Date().toISOString(),
        notes: "Troca via IA",
      });

      return { ok: true, oilChange };
    },

    async getVehicleStats(args: { vehicleName: string; limit?: number }) {
      const vehicle = findVehicle(args.vehicleName);
      if (!vehicle) return { stats: null, error: "Veículo não encontrado." };

      const stats = computeVehicleStats(vehicle, deps.fuelings, deps.oilChanges, deps.vehicleExpenses);
      const myFuelings = deps.fuelings.filter((f) => f.vehicleId === vehicle.id);
      const comparison = computeFuelBreakdown(myFuelings, stats.segments, vehicle.fuelType);
      const stationRanking = computeStationRanking(myFuelings).slice(0, 5);
      const today = toIsoDay(new Date());
      const reminders = (deps.vehicleReminders ?? [])
        .filter((r) => r.vehicleId === vehicle.id && !r.doneAt)
        .map((r) => {
          const st = reminderStatus(r, today, stats.lastOdometer);
          return {
            title: r.title,
            kind: r.kind,
            state: st.state,
            label: reminderLabel(st, r),
            dueDate: r.dueDate,
            dueKm: r.dueKm,
            estimatedCost: r.estimatedCost,
          };
        });

      return {
        stats: buildVehicleStatsPayload(vehicle, stats, args.limit, comparison),
        stationRanking,
        reminders,
      };
    },

    async addVehicleExpense(args: AddVehicleExpenseArgs) {
      const vehicle = findVehicle(args.vehicleName);
      if (!vehicle) return { ok: false, error: "Veículo não encontrado." };

      const isoDate = args.date ? normalizeDateToNoonIso(args.date) : new Date().toISOString();
      let expenseTransactionId: string | undefined;
      if (args.createTransaction !== false && deps.addTransaction && args.amount > 0) {
        const pay = resolveExpenseAccount(args.account, args.paymentMethod);
        if ("error" in pay) return { ok: false, error: pay.error };
        const tx = await deps.addTransaction({
          type: "expense",
          amount: args.amount,
          categoryId: transportCategoryId(),
          description: `${args.description} · ${vehicle.name}`,
          date: isoDate,
          accountId: pay.accountId,
          paymentMethod: pay.paymentMethod,
        });
        expenseTransactionId = tx.id;
      }

      const expense = await deps.addVehicleExpense({
        vehicleId: vehicle.id,
        description: args.description,
        amount: args.amount,
        odometer: args.odometer,
        date: isoDate,
        transactionId: expenseTransactionId,
      });

      return { ok: true, expense, linkedToStatement: !!expenseTransactionId };
    },

    async listVehicleReminders(args: { vehicleName?: string }) {
      const targets = args.vehicleName ? [findVehicle(args.vehicleName)].filter(Boolean) as Vehicle[] : deps.vehicles;
      if (args.vehicleName && targets.length === 0) {
        return { ok: false, error: "Veículo não encontrado." };
      }

      const today = toIsoDay(new Date());
      const items = targets.map((v) => {
        const stats = computeVehicleStats(v, deps.fuelings, deps.oilChanges, deps.vehicleExpenses);
        const reminders = (deps.vehicleReminders ?? [])
          .filter((r) => r.vehicleId === v.id && !r.doneAt)
          .map((r) => {
            const st = reminderStatus(r, today, stats.lastOdometer);
            return {
              id: r.id,
              title: r.title,
              kind: r.kind,
              state: st.state,
              label: reminderLabel(st, r),
              dueDate: r.dueDate,
              dueKm: r.dueKm,
              estimatedCost: r.estimatedCost,
            };
          });

        return {
          vehicle: v.name,
          currentOdometer: stats.lastOdometer,
          oilStatus: stats.oilStatus,
          kmRemainingOil: stats.kmRemainingOil,
          reminders,
        };
      });

      return { ok: true, vehicles: items };
    },

    async addVehicleReminder(args: {
      vehicleName: string;
      title: string;
      kind?: VehicleReminderKind;
      dueDate?: string;
      dueKm?: number;
      repeatsYearly?: boolean;
      repeatEveryKm?: number;
      estimatedCost?: number;
      notes?: string;
    }) {
      if (!deps.addVehicleReminder) {
        return { ok: false, error: "Lembretes de veículo não configurados." };
      }
      const vehicle = findVehicle(args.vehicleName);
      if (!vehicle) {
        return {
          ok: false,
          error: "Veículo não encontrado.",
          availableVehicles: deps.vehicles.map((v) => v.name),
        };
      }
      if (!args.dueDate && !(args.dueKm && args.dueKm > 0)) {
        return { ok: false, error: "Informe uma data (dueDate) e/ou quilometragem (dueKm)." };
      }

      const reminder = await deps.addVehicleReminder({
        vehicleId: vehicle.id,
        title: args.title.trim(),
        kind: args.kind ?? "revisao",
        dueDate: args.dueDate,
        dueKm: args.dueKm,
        repeatsYearly: args.repeatsYearly,
        repeatEveryKm: args.repeatEveryKm,
        estimatedCost: args.estimatedCost,
        notes: args.notes?.trim() || undefined,
      });

      return { ok: true, vehicle: vehicle.name, reminder };
    },

    async completeVehicleReminder(args: {
      title: string;
      vehicleName?: string;
      odometer?: number;
    }) {
      if (!deps.updateVehicleReminder) {
        return { ok: false, error: "Conclusão de lembretes não configurada." };
      }
      const q = (args.title ?? "").trim().toLowerCase();
      const targetVehicle = args.vehicleName ? findVehicle(args.vehicleName) : undefined;
      const open = (deps.vehicleReminders ?? []).filter(
        (r) =>
          !r.doneAt &&
          (!targetVehicle || r.vehicleId === targetVehicle.id) &&
          r.title.toLowerCase().includes(q),
      );
      if (open.length === 0) {
        return { ok: false, error: `Nenhum lembrete em aberto encontrado para "${args.title}".` };
      }
      const rem = open[0]!;
      const doneAt = toIsoDay(new Date());
      await deps.updateVehicleReminder(rem.id, { doneAt });

      let nextReminder: VehicleReminder | undefined;
      if ((rem.repeatsYearly || rem.repeatEveryKm) && deps.addVehicleReminder) {
        const nextDueDate =
          rem.repeatsYearly && rem.dueDate
            ? `${Number(rem.dueDate.slice(0, 4)) + 1}${rem.dueDate.slice(4)}`
            : undefined;
        const baseKm = args.odometer ?? rem.dueKm;
        const nextDueKm =
          rem.repeatEveryKm && baseKm ? baseKm + rem.repeatEveryKm : undefined;
        if (nextDueDate || nextDueKm) {
          nextReminder = await deps.addVehicleReminder({
            vehicleId: rem.vehicleId,
            title: rem.title,
            kind: rem.kind,
            dueDate: nextDueDate,
            dueKm: nextDueKm,
            repeatsYearly: rem.repeatsYearly,
            repeatEveryKm: rem.repeatEveryKm,
            estimatedCost: rem.estimatedCost,
            notes: rem.notes,
          });
        }
      }

      return {
        ok: true,
        completed: rem.title,
        doneAt,
        nextScheduled: nextReminder
          ? { title: nextReminder.title, dueDate: nextReminder.dueDate, dueKm: nextReminder.dueKm }
          : null,
      };
    },
  };
}
