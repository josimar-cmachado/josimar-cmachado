import Dexie, { type EntityTable } from 'dexie';
import type {
  AppEvent,
  Earning,
  Expense,
  FixedCost,
  FuelLog,
  Platform,
  Reminder,
  Settings,
  Shift,
  Vehicle,
} from '../domain/types';

export class AppDB extends Dexie {
  vehicles!: EntityTable<Vehicle, 'id'>;
  fixedCosts!: EntityTable<FixedCost, 'id'>;
  platforms!: EntityTable<Platform, 'id'>;
  shifts!: EntityTable<Shift, 'id'>;
  earnings!: EntityTable<Earning, 'id'>;
  fuelLogs!: EntityTable<FuelLog, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  reminders!: EntityTable<Reminder, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  events!: EntityTable<AppEvent, 'id'>;

  constructor() {
    super('rodalucro');
    this.version(1).stores({
      vehicles: '++id',
      fixedCosts: '++id',
      platforms: '++id',
      shifts: '++id, startAt, vehicleId',
      earnings: '++id, shiftId',
      fuelLogs: '++id, at, vehicleId',
      expenses: '++id, at, vehicleId',
      reminders: '++id, vehicleId',
      settings: 'id',
      events: '++id, at, name',
    });
  }
}

export const db = new AppDB();

export const TABLES = [
  'vehicles',
  'fixedCosts',
  'platforms',
  'shifts',
  'earnings',
  'fuelLogs',
  'expenses',
  'reminders',
  'settings',
  'events',
] as const;

export const DEFAULT_PLATFORMS: Omit<Platform, 'id'>[] = [
  { name: 'Uber', color: '#111827', active: true },
  { name: '99', color: '#f59e0b', active: true },
  { name: 'inDrive', color: '#84cc16', active: false },
  { name: 'Particular', color: '#6366f1', active: false },
];
