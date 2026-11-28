import { describe, expect, it, vi } from "vitest";
import { buildBriefingHandlers } from "./handlers/briefing";
import { buildGoalHandlers } from "./handlers/goal";
import { buildShiftHandlers } from "./handlers/shift";
import { buildVehicleHandlers } from "./handlers/vehicle";
import { AI_TOOLS } from "./toolDefinitions";
import type { Goal, Shift, Transaction, Vehicle, VehicleReminder } from "../types";

describe("Finn AI upgrades (Goals, Shifts, Vehicles, Briefing)", () => {
  it("exposes all new tool definitions in AI_TOOLS", () => {
    const names = AI_TOOLS.map((t) => t.function.name);
    expect(names).toContain("create_goal");
    expect(names).toContain("simulate_goal");
    expect(names).toContain("get_shift_insights");
    expect(names).toContain("list_vehicle_reminders");
    expect(names).toContain("add_vehicle_reminder");
  });

  it("creates an emergency fund goal automatically from real spending and simulates extra deposits", async () => {
    const nowIso = new Date().toISOString();
    const transactions: Transaction[] = [
      { id: "t1", type: "expense", amount: 3000, categoryId: "food", description: "Mercado", date: nowIso, createdAt: nowIso },
      { id: "t2", type: "expense", amount: 500, categoryId: "savings", description: "Meta", date: nowIso, createdAt: nowIso },
    ];
    const addGoal = vi.fn(async (input: Omit<Goal, "id" | "createdAt" | "currentAmount">) => ({
      ...input,
      id: "goal_new",
      currentAmount: 0,
      createdAt: nowIso,
    }));
    const addGoalDeposit = vi.fn(async (d: any) => ({
      ...d,
      id: "gd_1",
      type: d.type ?? "deposit",
      createdAt: nowIso,
    }));

    const existingGoal: Goal = {
      id: "g1",
      name: "Viagem",
      type: "target_value",
      targetAmount: 12000,
      currentAmount: 2000,
      isYielding: false,
      estimatedYield: 0,
      icon: "✈️",
      color: "#3B82F6",
      createdAt: nowIso,
    };

    const handlers = buildGoalHandlers({
      goals: [existingGoal],
      goalDeposits: [],
      transactions,
      addGoal,
      addGoalDeposit,
    });

    const created = await handlers.createGoal({ name: "Reserva de Emergência", months: 12 });
    expect(created.ok).toBe(true);
    expect(addGoal).toHaveBeenCalledWith(expect.objectContaining({ targetAmount: 18000 }));

    const withdrawFail = await handlers.addGoalDeposit({
      goalTitle: "Viagem",
      amount: 5000,
      type: "withdraw",
    });
    expect(withdrawFail.ok).toBe(false);

    const withdrawOk = await handlers.addGoalDeposit({
      goalTitle: "Viagem",
      amount: 500,
      type: "withdraw",
    });
    expect(withdrawOk.ok).toBe(true);
    expect(addGoalDeposit).toHaveBeenCalledWith(expect.objectContaining({ type: "withdraw", amount: 500 }));

    const sim = await handlers.simulateGoal({ goalTitle: "Viagem", monthlyAmount: 1000 });
    expect(sim.ok).toBe(true);
    expect((sim as any).monthsToReach).toBe(10);
  });

  it("detects shift conflicts in get_shift_insights and add_shift_single", async () => {
    const shifts: Shift[] = [
      { id: "s1", name: "UTI", type: "extra", value: 1200, date: "2026-06-10", startTime: "07:00", endTime: "19:00", isPaid: false, createdAt: "2026-06-01T00:00:00Z" },
      { id: "s2", name: "PS", type: "ordinary", date: "2026-06-10", startTime: "13:00", endTime: "19:00", isPaid: false, createdAt: "2026-06-01T00:00:00Z" },
    ];
    const handlers = buildShiftHandlers({
      shifts,
      shiftRules: [],
      addShift: vi.fn(async (s) => ({ ...s, id: "s3", createdAt: "2026-06-01T00:00:00Z" })),
      updateShift: vi.fn(),
      addShiftRule: vi.fn(),
      generateShiftsFromRule: vi.fn(),
      addTransaction: vi.fn(),
      removeTransaction: vi.fn(),
    });

    const insightsRes = await handlers.get_shift_insights({ month: 6, year: 2026 });
    expect(insightsRes.insights.conflictDays).toEqual(["2026-06-10"]);
    expect(insightsRes.insights.hourlyRateExtra).toBe(100);

    const added = await handlers.add_shift_single({
      name: "Sobreaviso",
      type: "extra",
      value: 500,
      date: "2026-06-10",
      startTime: "08:00",
      endTime: "12:00",
    });
    expect(added.conflicts.length).toBeGreaterThan(0);
  });

  it("lists and creates vehicle reminders and surfaces them in morning briefing", async () => {
    const vehicle: Vehicle = {
      id: "v1",
      name: "Civic",
      fuelType: "flex",
      initialOdometer: 49800,
      createdAt: "2026-01-01T00:00:00Z",
    };
    const reminders: VehicleReminder[] = [
      {
        id: "r1",
        vehicleId: "v1",
        kind: "pneus",
        title: "Rodízio de pneus",
        dueKm: 50000,
        createdAt: "2026-01-01T00:00:00Z",
      },
    ];
    const addVehicleReminder = vi.fn(async (r: Omit<VehicleReminder, "id" | "createdAt">) => ({
      ...r,
      id: "r2",
      createdAt: "2026-01-02T00:00:00Z",
    }));

    const vehicleHandlers = buildVehicleHandlers({
      vehicles: [vehicle],
      fuelings: [],
      oilChanges: [],
      vehicleExpenses: [],
      vehicleReminders: reminders,
      addFueling: vi.fn(),
      addOilChange: vi.fn(),
      addVehicleExpense: vi.fn(),
      addVehicleReminder,
    });

    const listed = await vehicleHandlers.listVehicleReminders({ vehicleName: "Civic" });
    expect(listed.ok).toBe(true);
    expect((listed as any).vehicles[0].reminders[0].state).toBe("soon");

    const added = await vehicleHandlers.addVehicleReminder({
      vehicleName: "Civic",
      title: "Revisão 60 mil",
      kind: "revisao",
      dueKm: 60000,
    });
    expect(added.ok).toBe(true);
    expect(addVehicleReminder).toHaveBeenCalledTimes(1);

    const briefingHandlers = buildBriefingHandlers({
      shifts: [],
      recurring: [],
      loans: [],
      goals: [],
      vehicles: [vehicle],
      fuelings: [],
      oilChanges: [],
      vehicleExpenses: [],
      vehicleReminders: reminders,
    });
    const brief = await briefingHandlers.get_morning_briefing();
    expect(brief.briefing.vehicleAlerts.length).toBe(1);
    expect(brief.briefing.vehicleAlerts[0]?.item).toBe("Rodízio de pneus");
  });
});
