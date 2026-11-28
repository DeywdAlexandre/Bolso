import { normalizeDateToNoonIso, toIsoDay } from "../../format";
import { computeFuelBreakdown, computeStationRanking } from "../../fuelComparison";
import type {
  FuelUsed,
  Fueling,
  OilChange,
  TankStatus,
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
  addFueling: (f: Omit<Fueling, "id" | "createdAt">) => Promise<Fueling>;
  addOilChange: (o: Omit<OilChange, "id" | "createdAt">) => Promise<OilChange>;
  addVehicleExpense: (e: Omit<VehicleExpense, "id" | "createdAt">) => Promise<VehicleExpense>;
  addVehicleReminder?: (r: Omit<VehicleReminder, "id" | "createdAt">) => Promise<VehicleReminder>;
}) {
  const findVehicle = (query: string) =>
    deps.vehicles.find(
      (v) =>
        v.name.toLowerCase().includes(query.toLowerCase()) ||
        v.plate?.toLowerCase().includes(query.toLowerCase()),
    );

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

    async addFueling(args: {
      vehicleName: string;
      amount: number;
      liters: number;
      odometer: number;
      date?: string;
      tankStatus?: TankStatus;
      fuelUsed?: FuelUsed;
      station?: string;
    }) {
      const vehicle = findVehicle(args.vehicleName);
      if (!vehicle) return { ok: false, error: "Veículo não encontrado." };

      const fueling = await deps.addFueling({
        vehicleId: vehicle.id,
        liters: args.liters,
        pricePerLiter: args.liters > 0 ? args.amount / args.liters : 0,
        odometer: args.odometer,
        date: args.date ? normalizeDateToNoonIso(args.date) : new Date().toISOString(),
        totalCost: args.amount,
        tankStatus: args.tankStatus || "partial",
        fuelUsed: args.fuelUsed,
        station: args.station?.trim() || undefined,
      });

      return { ok: true, fueling };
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

      const expense = await deps.addVehicleExpense({
        vehicleId: vehicle.id,
        description: args.description,
        amount: args.amount,
        odometer: args.odometer,
        date: args.date ? normalizeDateToNoonIso(args.date) : new Date().toISOString(),
      });

      return { ok: true, expense };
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
  };
}
