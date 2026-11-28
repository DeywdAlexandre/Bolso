import { normalizeDateToNoonIso } from "../../format";
import { computeFuelBreakdown } from "../../fuelComparison";
import type { FuelUsed, Fueling, OilChange, TankStatus, Vehicle, VehicleExpense } from "../../types";
import { computeVehicleStats } from "../../vehicleStats";
import { buildVehicleStatsPayload } from "../vehiclePayload";
import type { AddVehicleExpenseArgs } from "../toolTypes";

export function buildVehicleHandlers(deps: {
  vehicles: Vehicle[];
  fuelings: Fueling[];
  oilChanges: OilChange[];
  vehicleExpenses: VehicleExpense[];
  addFueling: (f: Omit<Fueling, "id" | "createdAt">) => Promise<Fueling>;
  addOilChange: (o: Omit<OilChange, "id" | "createdAt">) => Promise<OilChange>;
  addVehicleExpense: (e: Omit<VehicleExpense, "id" | "createdAt">) => Promise<VehicleExpense>;
}) {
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
      const vehicle = deps.vehicles.find(
        (v) =>
          v.name.toLowerCase().includes(args.vehicleName.toLowerCase()) ||
          v.plate?.toLowerCase().includes(args.vehicleName.toLowerCase()),
      );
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
      const vehicle = deps.vehicles.find(
        (v) =>
          v.name.toLowerCase().includes(args.vehicleName.toLowerCase()) ||
          v.plate?.toLowerCase().includes(args.vehicleName.toLowerCase()),
      );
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
      const vehicle = deps.vehicles.find(
        (v) =>
          v.name.toLowerCase().includes(args.vehicleName.toLowerCase()) ||
          v.plate?.toLowerCase().includes(args.vehicleName.toLowerCase()),
      );
      if (!vehicle) return { stats: null, error: "Veículo não encontrado." };

      const stats = computeVehicleStats(vehicle, deps.fuelings, deps.oilChanges, deps.vehicleExpenses);
      const myFuelings = deps.fuelings.filter((f) => f.vehicleId === vehicle.id);
      const comparison = computeFuelBreakdown(myFuelings, stats.segments, vehicle.fuelType);
      return { stats: buildVehicleStatsPayload(vehicle, stats, args.limit, comparison) };
    },

    async addVehicleExpense(args: AddVehicleExpenseArgs) {
      const vehicle = deps.vehicles.find(
        (v) =>
          v.name.toLowerCase().includes(args.vehicleName.toLowerCase()) ||
          v.plate?.toLowerCase().includes(args.vehicleName.toLowerCase()),
      );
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
  };
}
