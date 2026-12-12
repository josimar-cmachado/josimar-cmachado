import { inRange, dayKey, type Range } from './dates';
import {
  DAY_EXPENSE_CATEGORIES,
  type Earning,
  type Expense,
  type FixedCost,
  type Fuel,
  type FuelLog,
  type Reminder,
  type Settings,
  type Shift,
  type Vehicle,
} from './types';

// ---------------------------------------------------------------------------
// Consumo
// ---------------------------------------------------------------------------

export interface ConsumptionSegment {
  fromKm: number;
  toKm: number;
  liters: number;
  kmPerLiter: number;
  /** Combustível predominante (>= 80% dos litros) ou "misto". */
  fuel: Fuel | 'misto';
  endAt: string;
}

/**
 * Trechos de consumo entre dois abastecimentos de tanque cheio.
 * Os litros contados são os de todos os abastecimentos após o tanque cheio
 * inicial, até o tanque cheio final (inclusive). Um trecho que contenha um
 * registro marcado como "esqueci o anterior" é descartado.
 */
export function consumptionSegments(logs: FuelLog[]): ConsumptionSegment[] {
  const sorted = [...logs].sort((a, b) => a.km - b.km || a.at.localeCompare(b.at));
  const segments: ConsumptionSegment[] = [];
  let startIdx = -1;

  for (let i = 0; i < sorted.length; i++) {
    const log = sorted[i];
    if (log.missedPrevious) {
      // A sequência foi quebrada: só um novo tanque cheio reinicia a contagem.
      startIdx = log.fullTank ? i : -1;
      continue;
    }
    if (!log.fullTank) continue;
    if (startIdx >= 0) {
      const part = sorted.slice(startIdx + 1, i + 1);
      const liters = part.reduce((s, l) => s + l.liters, 0);
      const km = log.km - sorted[startIdx].km;
      if (liters > 0 && km > 0) {
        segments.push({
          fromKm: sorted[startIdx].km,
          toKm: log.km,
          liters,
          kmPerLiter: km / liters,
          fuel: predominantFuel(part),
          endAt: log.at,
        });
      }
    }
    startIdx = i;
  }
  return segments;
}

function predominantFuel(part: FuelLog[]): Fuel | 'misto' {
  const total = part.reduce((s, l) => s + l.liters, 0);
  const byFuel = new Map<Fuel, number>();
  for (const l of part) byFuel.set(l.fuel, (byFuel.get(l.fuel) ?? 0) + l.liters);
  for (const [fuel, liters] of byFuel) if (liters / total >= 0.8) return fuel;
  return 'misto';
}

/** Média ponderada (total de km ÷ total de litros) dos trechos válidos. */
export function averageKmPerLiter(segments: ConsumptionSegment[], lastN = 6): number | null {
  const recent = segments.slice(-lastN);
  const km = recent.reduce((s, x) => s + (x.toKm - x.fromKm), 0);
  const liters = recent.reduce((s, x) => s + x.liters, 0);
  return liters > 0 ? km / liters : null;
}

/** Preço médio por litro (ponderado por litros) dos últimos abastecimentos. */
export function averagePricePerLiterCents(logs: FuelLog[], lastN = 5): number | null {
  const recent = [...logs].sort((a, b) => a.at.localeCompare(b.at)).slice(-lastN);
  const liters = recent.reduce((s, l) => s + l.liters, 0);
  const total = recent.reduce((s, l) => s + l.totalCents, 0);
  return liters > 0 ? total / liters : null;
}

// ---------------------------------------------------------------------------
// Custos
// ---------------------------------------------------------------------------

const WEEKS_PER_MONTH = 52 / 12;

export function weeklyFixedCents(costs: FixedCost[]): number {
  return costs
    .filter((c) => c.active)
    .reduce((s, c) => s + (c.period === 'semanal' ? c.amountCents : c.amountCents / WEEKS_PER_MONTH), 0);
}

/**
 * Rateio dos custos fixos por dia trabalhado. Usa os dias planejados por
 * semana (e não os já trabalhados) para o valor não oscilar ao longo da semana.
 */
export function fixedPerWorkedDayCents(costs: FixedCost[], workDaysPerWeek: number): number {
  const days = Math.min(7, Math.max(1, workDaysPerWeek));
  return weeklyFixedCents(costs) / days;
}

export interface CostModel {
  kmPerLiter: number;
  kmPerLiterSource: 'historico' | 'estimado';
  pricePerLiterCents: number;
  pricePerLiterSource: 'historico' | 'estimado';
  fuelCentsPerKm: number;
  wearCentsPerKm: number;
  /** Combustível + desgaste: o custo de rodar 1 km a mais. */
  variableCentsPerKm: number;
  fixedPerDayCents: number;
}

export function buildCostModel(
  vehicle: Vehicle,
  settings: Settings,
  fuelLogs: FuelLog[],
  fixedCosts: FixedCost[],
): CostModel {
  const avgKml = averageKmPerLiter(consumptionSegments(fuelLogs));
  const avgPrice = averagePricePerLiterCents(fuelLogs);
  const kmPerLiter = avgKml ?? Math.max(1, vehicle.estimatedKmPerLiter);
  const pricePerLiterCents = avgPrice ?? settings.fallbackFuelPriceCents;
  const fuelCentsPerKm = pricePerLiterCents / kmPerLiter;
  return {
    kmPerLiter,
    kmPerLiterSource: avgKml === null ? 'estimado' : 'historico',
    pricePerLiterCents,
    pricePerLiterSource: avgPrice === null ? 'estimado' : 'historico',
    fuelCentsPerKm,
    wearCentsPerKm: settings.wearCentsPerKm,
    variableCentsPerKm: fuelCentsPerKm + settings.wearCentsPerKm,
    fixedPerDayCents: fixedPerWorkedDayCents(fixedCosts, settings.workDaysPerWeek),
  };
}

// ---------------------------------------------------------------------------
// Resumo de período (dia, semana, mês)
// ---------------------------------------------------------------------------

export interface PeriodSummary {
  grossCents: number;
  rides: number;
  /** Faturamento só dos lançamentos com nº de corridas informado (para o ganho por corrida). */
  grossWithRidesCents: number;
  km: number;
  hours: number;
  workedDays: number;
  shifts: number;
  fuelCents: number;
  wearCents: number;
  fixedCents: number;
  dayExpensesCents: number;
  totalCostCents: number;
  netCents: number;
  grossPerKmCents: number | null;
  costPerKmCents: number | null;
  netPerHourCents: number | null;
  byPlatform: Map<number, { grossCents: number; rides: number }>;
}

/**
 * Lucro estimado do período (regime de competência): o combustível entra
 * pelos km rodados × custo por km, e não pela data do abastecimento, para um
 * dia com tanque cheio não parecer prejuízo e o seguinte lucro inflado.
 * Somente turnos encerrados entram na conta.
 */
export function summarizePeriod(
  range: Range,
  shifts: Shift[],
  earnings: Earning[],
  expenses: Expense[],
  model: CostModel,
): PeriodSummary {
  const closed = shifts.filter((s) => s.endAt && s.endKm !== undefined && inRange(s.startAt, range));
  const ids = new Set(closed.map((s) => s.id));
  const periodEarnings = earnings.filter((e) => ids.has(e.shiftId));

  const byPlatform = new Map<number, { grossCents: number; rides: number }>();
  for (const e of periodEarnings) {
    const cur = byPlatform.get(e.platformId) ?? { grossCents: 0, rides: 0 };
    cur.grossCents += e.amountCents;
    cur.rides += e.rides ?? 0;
    byPlatform.set(e.platformId, cur);
  }

  const grossCents = periodEarnings.reduce((s, e) => s + e.amountCents, 0);
  const rides = periodEarnings.reduce((s, e) => s + (e.rides ?? 0), 0);
  const grossWithRidesCents = periodEarnings.filter((e) => (e.rides ?? 0) > 0).reduce((s, e) => s + e.amountCents, 0);
  const km = closed.reduce((s, sh) => s + Math.max(0, (sh.endKm ?? sh.startKm) - sh.startKm), 0);
  const hours = closed.reduce(
    (s, sh) => s + Math.max(0, new Date(sh.endAt!).getTime() - new Date(sh.startAt).getTime()) / 3_600_000,
    0,
  );
  const workedDays = new Set(closed.map((s) => dayKey(s.startAt))).size;

  const fuelCents = km * model.fuelCentsPerKm;
  const wearCents = km * model.wearCentsPerKm;
  const fixedCents = workedDays * model.fixedPerDayCents;
  const dayExpensesCents = expenses
    .filter((x) => DAY_EXPENSE_CATEGORIES.includes(x.category) && inRange(x.at, range))
    .reduce((s, x) => s + x.amountCents, 0);
  const totalCostCents = fuelCents + wearCents + fixedCents + dayExpensesCents;
  const netCents = grossCents - totalCostCents;

  return {
    grossCents,
    rides,
    grossWithRidesCents,
    km,
    hours,
    workedDays,
    shifts: closed.length,
    fuelCents,
    wearCents,
    fixedCents,
    dayExpensesCents,
    totalCostCents,
    netCents,
    grossPerKmCents: km > 0 ? grossCents / km : null,
    costPerKmCents: km > 0 ? totalCostCents / km : null,
    netPerHourCents: hours > 0 ? netCents / hours : null,
    byPlatform,
  };
}

// ---------------------------------------------------------------------------
// Calculadora "Vale a pena?"
// ---------------------------------------------------------------------------

export type RideVerdict = 'prejuizo' | 'nao_cobre_fixos' | 'vale';

export interface RideCheck {
  totalKm: number;
  variableCostCents: number;
  profitCents: number;
  perKmCents: number;
  breakEvenPerKmCents: number;
  verdict: RideVerdict;
}

/** Km médios por dia trabalhado nos turnos informados; padrão 150 km sem histórico. */
export function averageKmPerWorkedDay(shifts: Shift[]): number {
  const closed = shifts.filter((s) => s.endKm !== undefined);
  const days = new Set(closed.map((s) => dayKey(s.startAt))).size;
  const km = closed.reduce((s, sh) => s + Math.max(0, sh.endKm! - sh.startKm), 0);
  return days > 0 && km > 0 ? km / days : 150;
}

/**
 * Vermelho: o valor não paga nem o combustível e o desgaste.
 * Amarelo: paga o custo variável, mas não a parte dos custos fixos por km.
 * Verde: cobre o custo total por km.
 */
export function checkRide(
  valueCents: number,
  pickupKm: number,
  tripKm: number,
  model: CostModel,
  avgKmPerDay: number,
): RideCheck {
  const totalKm = Math.max(0, pickupKm) + Math.max(0, tripKm);
  const variableCostCents = totalKm * model.variableCentsPerKm;
  const breakEvenPerKmCents = model.variableCentsPerKm + model.fixedPerDayCents / Math.max(1, avgKmPerDay);
  const perKmCents = totalKm > 0 ? valueCents / totalKm : 0;
  let verdict: RideVerdict;
  if (valueCents < variableCostCents) verdict = 'prejuizo';
  else if (perKmCents < breakEvenPerKmCents) verdict = 'nao_cobre_fixos';
  else verdict = 'vale';
  return {
    totalKm,
    variableCostCents,
    profitCents: valueCents - variableCostCents,
    perKmCents,
    breakEvenPerKmCents,
    verdict,
  };
}

// ---------------------------------------------------------------------------
// Odômetro e lembretes
// ---------------------------------------------------------------------------

export function currentOdometer(vehicle: Vehicle, shifts: Shift[], fuelLogs: FuelLog[]): number {
  let km = vehicle.initialKm;
  for (const s of shifts) km = Math.max(km, s.startKm, s.endKm ?? 0);
  for (const f of fuelLogs) km = Math.max(km, f.km);
  return km;
}

export type ReminderState = 'ok' | 'proximo' | 'vencido';

export interface ReminderStatus {
  nextKm: number;
  remainingKm: number;
  /** 0 a 1: quanto do intervalo já foi rodado. */
  progress: number;
  state: ReminderState;
}

export function reminderStatus(r: Reminder, odometer: number): ReminderStatus {
  const nextKm = r.lastKm + r.intervalKm;
  const remainingKm = nextKm - odometer;
  const progress = Math.min(1, Math.max(0, (odometer - r.lastKm) / Math.max(1, r.intervalKm)));
  const warnAt = Math.min(1000, r.intervalKm * 0.1);
  const state: ReminderState = remainingKm <= 0 ? 'vencido' : remainingKm <= warnAt ? 'proximo' : 'ok';
  return { nextKm, remainingKm, progress, state };
}

// ---------------------------------------------------------------------------
// Abastecimento: preencher 2 de 3 campos
// ---------------------------------------------------------------------------

export interface FuelFields {
  liters: number | null;
  pricePerLiterCents: number | null;
  totalCents: number | null;
}

/** Completa o campo faltante. Retorna null se houver menos de 2 valores. */
export function completeFuelFields(f: FuelFields): { liters: number; pricePerLiterCents: number; totalCents: number } | null {
  const { liters, pricePerLiterCents: price, totalCents: total } = f;
  if (total !== null && price !== null && price > 0) {
    return { liters: liters ?? round(total / price, 3), pricePerLiterCents: price, totalCents: total };
  }
  if (liters !== null && price !== null && liters > 0) {
    return { liters, pricePerLiterCents: price, totalCents: Math.round(liters * price) };
  }
  if (liters !== null && total !== null && liters > 0) {
    return { liters, pricePerLiterCents: round(total / liters, 1), totalCents: total };
  }
  return null;
}

function round(n: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}
