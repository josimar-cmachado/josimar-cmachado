// Modelo de dados do MVP. Valores em dinheiro são sempre inteiros em centavos.

export type Fuel = 'gasolina' | 'etanol' | 'diesel' | 'gnv';

export const FUEL_LABEL: Record<Fuel, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
  gnv: 'GNV',
};

export interface Vehicle {
  id?: number;
  name: string;
  fuels: Fuel[];
  /** Consumo informado no cadastro; usado até existirem abastecimentos suficientes. */
  estimatedKmPerLiter: number;
  initialKm: number;
}

export type CostPeriod = 'semanal' | 'mensal';

export interface FixedCost {
  id?: number;
  name: string;
  amountCents: number;
  period: CostPeriod;
  active: boolean;
}

export interface Platform {
  id?: number;
  name: string;
  color: string;
  active: boolean;
}

export interface Shift {
  id?: number;
  vehicleId: number;
  startAt: string; // ISO
  startKm: number;
  endAt?: string; // ausente = turno em andamento
  endKm?: number;
}

export interface Earning {
  id?: number;
  shiftId: number;
  platformId: number;
  amountCents: number;
  rides?: number;
}

export interface FuelLog {
  id?: number;
  vehicleId: number;
  at: string;
  km: number;
  fuel: Fuel;
  liters: number;
  totalCents: number;
  fullTank: boolean;
  /** "Esqueci de registrar o abastecimento anterior": invalida o trecho. */
  missedPrevious: boolean;
}

export type ExpenseCategory =
  | 'alimentacao'
  | 'lavagem'
  | 'estacionamento'
  | 'pedagio'
  | 'multa'
  | 'manutencao'
  | 'outros';

export const EXPENSE_LABEL: Record<ExpenseCategory, string> = {
  alimentacao: 'Alimentação',
  lavagem: 'Lavagem',
  estacionamento: 'Estacionamento',
  pedagio: 'Pedágio',
  multa: 'Multa',
  manutencao: 'Manutenção',
  outros: 'Outros',
};

/**
 * Manutenção é paga com a reserva por km (desgaste), por isso não é
 * descontada de novo no lucro do dia.
 */
export const DAY_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'alimentacao',
  'lavagem',
  'estacionamento',
  'pedagio',
  'multa',
  'outros',
];

export interface Expense {
  id?: number;
  vehicleId: number;
  at: string;
  category: ExpenseCategory;
  amountCents: number;
  note?: string;
}

export interface Reminder {
  id?: number;
  vehicleId: number;
  name: string;
  intervalKm: number;
  lastKm: number;
}

export interface Settings {
  id: 'main';
  onboarded: boolean;
  workDaysPerWeek: number;
  dailyGoalCents: number;
  /** Reserva de manutenção/desgaste por km (pneus, óleo, freios...). */
  wearCentsPerKm: number;
  /** Preço do combustível usado até existir histórico de abastecimentos. */
  fallbackFuelPriceCents: number;
}

export interface AppEvent {
  id?: number;
  at: string;
  name: string;
  props?: Record<string, string | number | boolean>;
}
