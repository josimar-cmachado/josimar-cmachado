import { useLiveQuery } from 'dexie-react-hooks';
import { buildCostModel, currentOdometer, type CostModel } from '../domain/calc';
import type { Earning, Expense, FixedCost, FuelLog, Platform, Reminder, Settings, Shift, Vehicle } from '../domain/types';
import { db } from './db';

export interface AppData {
  settings: Settings;
  vehicle: Vehicle;
  fixedCosts: FixedCost[];
  platforms: Platform[];
  shifts: Shift[];
  earnings: Earning[];
  fuelLogs: FuelLog[];
  expenses: Expense[];
  reminders: Reminder[];
  model: CostModel;
  odometer: number;
  openShift: Shift | undefined;
}

/**
 * Carrega tudo de uma vez. Para o volume de um motorista (alguns milhares de
 * registros por ano) isso é rápido e simplifica as telas; se crescer, dá para
 * filtrar por período aqui.
 */
export function useAppData(): AppData | null | undefined {
  return useLiveQuery(async () => {
    const settings = await db.settings.get('main');
    const vehicle = (await db.vehicles.toArray())[0];
    if (!settings?.onboarded || !vehicle) return null;
    const [fixedCosts, platforms, shifts, earnings, fuelLogs, expenses, reminders] = await Promise.all([
      db.fixedCosts.toArray(),
      db.platforms.toArray(),
      db.shifts.orderBy('startAt').toArray(),
      db.earnings.toArray(),
      db.fuelLogs.orderBy('at').toArray(),
      db.expenses.orderBy('at').toArray(),
      db.reminders.toArray(),
    ]);
    return {
      settings,
      vehicle,
      fixedCosts,
      platforms,
      shifts,
      earnings,
      fuelLogs,
      expenses,
      reminders,
      model: buildCostModel(vehicle, settings, fuelLogs, fixedCosts),
      odometer: currentOdometer(vehicle, shifts, fuelLogs),
      openShift: shifts.find((s) => !s.endAt),
    };
  });
}
