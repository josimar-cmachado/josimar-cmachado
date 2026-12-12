import { describe, expect, it } from 'vitest';
import {
  averageKmPerLiter,
  buildCostModel,
  checkRide,
  completeFuelFields,
  consumptionSegments,
  fixedPerWorkedDayCents,
  reminderStatus,
  summarizePeriod,
  weeklyFixedCents,
} from './calc';
import { dayRange, weekRange } from './dates';
import { parseDecimal, parseMoneyToCents } from './format';
import type { FixedCost, FuelLog, Settings, Shift, Vehicle } from './types';

const fuel = (km: number, liters: number, fullTank = true, extra: Partial<FuelLog> = {}): FuelLog => ({
  vehicleId: 1,
  at: new Date(2026, 0, 1, 0, 0, km).toISOString(),
  km,
  fuel: 'gasolina',
  liters,
  totalCents: Math.round(liters * 600),
  fullTank,
  missedPrevious: false,
  ...extra,
});

const vehicle: Vehicle = { id: 1, name: 'Carro', fuels: ['gasolina'], estimatedKmPerLiter: 10, initialKm: 0 };
const settings: Settings = {
  id: 'main',
  onboarded: true,
  workDaysPerWeek: 6,
  dailyGoalCents: 20000,
  wearCentsPerKm: 10,
  fallbackFuelPriceCents: 600,
};

describe('consumo', () => {
  it('calcula trecho entre dois tanques cheios', () => {
    const segs = consumptionSegments([fuel(1000, 40), fuel(1400, 32)]);
    expect(segs).toHaveLength(1);
    expect(segs[0].kmPerLiter).toBeCloseTo(12.5);
  });

  it('soma os abastecimentos parciais do trecho', () => {
    const segs = consumptionSegments([fuel(1000, 40), fuel(1200, 10, false), fuel(1500, 30)]);
    expect(segs).toHaveLength(1);
    expect(segs[0].liters).toBe(40);
    expect(segs[0].kmPerLiter).toBeCloseTo(12.5);
  });

  it('descarta o trecho com registro esquecido', () => {
    const segs = consumptionSegments([
      fuel(1000, 40),
      fuel(1500, 30, true, { missedPrevious: true }),
      fuel(1800, 25),
    ]);
    expect(segs).toHaveLength(1);
    expect(segs[0].fromKm).toBe(1500);
    expect(segs[0].kmPerLiter).toBeCloseTo(12);
  });

  it('a média é ponderada por litros, não a média simples dos km/l', () => {
    const segs = consumptionSegments([fuel(0, 40), fuel(100, 10), fuel(1100, 50)]);
    // trechos: 100 km/10 L (10) e 1000 km/50 L (20): média ponderada = 1100/60
    expect(averageKmPerLiter(segs)).toBeCloseTo(1100 / 60);
  });

  it('identifica trecho misto em carro flex', () => {
    const segs = consumptionSegments([
      fuel(0, 40),
      fuel(200, 20, false, { fuel: 'etanol' }),
      fuel(500, 20),
    ]);
    expect(segs[0].fuel).toBe('misto');
  });
});

describe('custos fixos', () => {
  const costs: FixedCost[] = [
    { name: 'Aluguel', amountCents: 60000, period: 'semanal', active: true },
    { name: 'Celular', amountCents: 5200, period: 'mensal', active: true },
    { name: 'Antigo', amountCents: 99999, period: 'semanal', active: false },
  ];

  it('converte mensal em semanal e ignora inativos', () => {
    expect(weeklyFixedCents(costs)).toBeCloseTo(60000 + 1200);
  });

  it('rateia pelos dias planejados', () => {
    expect(fixedPerWorkedDayCents(costs, 6)).toBeCloseTo(61200 / 6);
  });
});

describe('resumo do período', () => {
  const day = new Date(2026, 2, 10, 12);
  const shifts: Shift[] = [
    { id: 1, vehicleId: 1, startAt: new Date(2026, 2, 10, 6).toISOString(), startKm: 1000, endAt: new Date(2026, 2, 10, 14).toISOString(), endKm: 1200 },
    { id: 2, vehicleId: 1, startAt: new Date(2026, 2, 10, 18).toISOString(), startKm: 1200, endAt: new Date(2026, 2, 10, 20).toISOString(), endKm: 1250 },
    { id: 3, vehicleId: 1, startAt: new Date(2026, 2, 11, 6).toISOString(), startKm: 1250 },
  ];
  const earnings = [
    { shiftId: 1, platformId: 1, amountCents: 30000, rides: 15 },
    { shiftId: 2, platformId: 2, amountCents: 10000, rides: 4 },
  ];
  const expenses = [
    { vehicleId: 1, at: new Date(2026, 2, 10, 12).toISOString(), category: 'alimentacao' as const, amountCents: 2500 },
    { vehicleId: 1, at: new Date(2026, 2, 10, 13).toISOString(), category: 'manutencao' as const, amountCents: 30000 },
  ];
  const model = buildCostModel(vehicle, settings, [], [
    { name: 'Aluguel', amountCents: 60000, period: 'semanal', active: true },
  ]);

  it('usa estimativas do cadastro sem histórico', () => {
    expect(model.kmPerLiterSource).toBe('estimado');
    expect(model.fuelCentsPerKm).toBeCloseTo(60);
  });

  it('calcula o lucro do dia com rateio fixo cobrado uma vez por dia', () => {
    const s = summarizePeriod(dayRange(day), shifts, earnings, expenses, model);
    expect(s.shifts).toBe(2); // turno em andamento não entra
    expect(s.workedDays).toBe(1);
    expect(s.km).toBe(250);
    expect(s.hours).toBeCloseTo(10);
    expect(s.grossCents).toBe(40000);
    expect(s.fuelCents).toBeCloseTo(250 * 60);
    expect(s.wearCents).toBeCloseTo(250 * 10);
    expect(s.fixedCents).toBeCloseTo(10000);
    expect(s.dayExpensesCents).toBe(2500); // manutenção sai da reserva
    expect(s.netCents).toBeCloseTo(40000 - 15000 - 2500 - 10000 - 2500);
    expect(s.byPlatform.get(1)?.rides).toBe(15);
    expect(s.grossWithRidesCents).toBe(40000);
  });

  it('ganho por corrida ignora lançamentos sem nº de corridas', () => {
    const s = summarizePeriod(dayRange(day), shifts, [earnings[0], { ...earnings[1], rides: undefined }], [], model);
    expect(s.rides).toBe(15);
    expect(s.grossWithRidesCents).toBe(30000);
  });

  it('agrega a semana', () => {
    const s = summarizePeriod(weekRange(day), shifts, earnings, expenses, model);
    expect(s.grossCents).toBe(40000);
  });
});

describe('calculadora de corrida', () => {
  const model = buildCostModel(vehicle, settings, [], [
    { name: 'Aluguel', amountCents: 60000, period: 'semanal', active: true },
  ]);
  // custo variável = 70 centavos/km; fixo = 10000/dia; com 200 km/dia → +50/km: break-even 1,20/km

  it('vermelho quando não paga o custo variável', () => {
    expect(checkRide(500, 2, 8, model, 200).verdict).toBe('prejuizo');
  });
  it('amarelo quando não cobre os fixos', () => {
    expect(checkRide(1000, 2, 8, model, 200).verdict).toBe('nao_cobre_fixos');
  });
  it('verde quando cobre o custo total por km', () => {
    const r = checkRide(1500, 2, 8, model, 200);
    expect(r.verdict).toBe('vale');
    expect(r.profitCents).toBeCloseTo(800);
  });
});

describe('lembretes por km', () => {
  const r = { vehicleId: 1, name: 'Óleo', intervalKm: 10000, lastKm: 50000 };
  it('ok, próximo e vencido', () => {
    expect(reminderStatus(r, 52000).state).toBe('ok');
    expect(reminderStatus(r, 59200).state).toBe('proximo');
    expect(reminderStatus(r, 60100).state).toBe('vencido');
  });
});

describe('abastecimento 2 de 3', () => {
  it('calcula litros a partir de total e preço', () => {
    expect(completeFuelFields({ liters: null, pricePerLiterCents: 600, totalCents: 15000 })?.liters).toBe(25);
  });
  it('calcula total a partir de litros e preço', () => {
    expect(completeFuelFields({ liters: 30, pricePerLiterCents: 589, totalCents: null })?.totalCents).toBe(17670);
  });
  it('retorna null com um campo só', () => {
    expect(completeFuelFields({ liters: 30, pricePerLiterCents: null, totalCents: null })).toBeNull();
  });
});

describe('entrada de números', () => {
  it.each([
    ['12,50', 12.5],
    ['1.234,56', 1234.56],
    ['12.5', 12.5],
    ['1.234', 1234],
    ['R$ 99,90', 99.9],
    ['abc', null],
  ])('%s → %s', (input, expected) => {
    expect(parseDecimal(input)).toBe(expected);
  });
  it('dinheiro em centavos', () => {
    expect(parseMoneyToCents('5,99')).toBe(599);
  });
});
