import { useState } from 'react';
import { db, DEFAULT_PLATFORMS } from '../data/db';
import { track } from '../data/events';
import { formatMoney, parseDecimal, parseMoneyToCents } from '../domain/format';
import { weeklyFixedCents } from '../domain/calc';
import type { CostPeriod, FixedCost, Fuel } from '../domain/types';
import { Chips, Field } from '../ui/kit';

type FuelChoice = 'flex' | Fuel;
type CarSituation = 'alugado' | 'financiado' | 'quitado';

export function Onboarding() {
  const [step, setStep] = useState(0);

  // Passo 1: veículo
  const [name, setName] = useState('');
  const [fuel, setFuel] = useState<FuelChoice>('flex');
  const [kml, setKml] = useState('10');
  const [km, setKm] = useState('');

  // Passo 2: custos fixos
  const [car, setCar] = useState<CarSituation>('alugado');
  const [carCost, setCarCost] = useState('');
  const [carPeriod, setCarPeriod] = useState<CostPeriod>('semanal');
  const [insurance, setInsurance] = useState('');
  const [phone, setPhone] = useState('');
  const [other, setOther] = useState('');

  // Passo 3: trabalho
  const [platforms, setPlatforms] = useState(DEFAULT_PLATFORMS.map((p) => ({ ...p })));
  const [days, setDays] = useState('6');
  const [goal, setGoal] = useState('');
  const [fuelPrice, setFuelPrice] = useState('');
  const [wear, setWear] = useState('0,10');

  const kmNum = parseDecimal(km);
  const kmlNum = parseDecimal(kml);
  const step1Ok = name.trim() !== '' && kmNum !== null && kmNum >= 0 && kmlNum !== null && kmlNum > 0;

  const costs = buildCosts();
  const fuelPriceCents = parseMoneyToCents(fuelPrice);
  const daysNum = parseDecimal(days);
  const step3Ok =
    platforms.some((p) => p.active) && fuelPriceCents !== null && fuelPriceCents > 0 && daysNum !== null && daysNum >= 1 && daysNum <= 7;

  function buildCosts(): Omit<FixedCost, 'id'>[] {
    const list: Omit<FixedCost, 'id'>[] = [];
    const add = (n: string, v: string, period: CostPeriod) => {
      const c = parseMoneyToCents(v);
      if (c && c > 0) list.push({ name: n, amountCents: c, period, active: true });
    };
    if (car !== 'quitado') add(car === 'alugado' ? 'Aluguel do carro' : 'Parcela do financiamento', carCost, carPeriod);
    add('Seguro', insurance, 'mensal');
    add('Celular e internet', phone, 'mensal');
    add('Outros custos fixos', other, 'mensal');
    return list;
  }

  async function finish() {
    const fuels: Fuel[] = fuel === 'flex' ? ['gasolina', 'etanol'] : [fuel];
    const initialKm = Math.round(kmNum ?? 0);
    await db.transaction('rw', [db.vehicles, db.fixedCosts, db.platforms, db.reminders, db.settings], async () => {
      const vehicleId = (await db.vehicles.add({ name: name.trim(), fuels, estimatedKmPerLiter: kmlNum ?? 10, initialKm })) as number;
      await db.fixedCosts.bulkAdd(costs);
      await db.platforms.bulkAdd(platforms);
      await db.reminders.bulkAdd([
        { vehicleId, name: 'Troca de óleo', intervalKm: 10000, lastKm: initialKm },
        { vehicleId, name: 'Rodízio de pneus', intervalKm: 10000, lastKm: initialKm },
      ]);
      await db.settings.put({
        id: 'main',
        onboarded: true,
        workDaysPerWeek: Math.round(daysNum ?? 6),
        dailyGoalCents: parseMoneyToCents(goal) ?? 0,
        wearCentsPerKm: parseMoneyToCents(wear) ?? 0,
        fallbackFuelPriceCents: fuelPriceCents ?? 600,
      });
    });
    track('onboarding_concluido', { custos: costs.length, plataformas: platforms.filter((p) => p.active).length });
  }

  return (
    <div className="screen no-tabs">
      <div className="steps">
        {[0, 1, 2].map((i) => (
          <div key={i} className={i <= step ? 'on' : ''} />
        ))}
      </div>

      {step === 0 && (
        <>
          <h1>Vamos descobrir quanto você lucra de verdade</h1>
          <p className="muted">Primeiro, o seu carro. Leva menos de 1 minuto.</p>
          <Field label="Apelido do carro" value={name} onChange={setName} placeholder="Ex.: Onix prata" />
          <div className="field">
            <span>Combustível</span>
            <Chips
              value={fuel}
              onChange={setFuel}
              options={[
                { value: 'flex', label: 'Flex' },
                { value: 'gasolina', label: 'Gasolina' },
                { value: 'etanol', label: 'Etanol' },
                { value: 'diesel', label: 'Diesel' },
                { value: 'gnv', label: 'GNV' },
              ]}
            />
          </div>
          <Field
            label="Consumo aproximado (km/l)"
            value={kml}
            onChange={setKml}
            kind="decimal"
            hint="Uma estimativa basta. O app passa a usar o seu consumo real depois de dois abastecimentos de tanque cheio."
          />
          <Field label="Quilometragem atual (odômetro)" value={km} onChange={setKm} kind="numeric" placeholder="Ex.: 85320" />
          <button className="btn primary" disabled={!step1Ok} onClick={() => setStep(1)}>
            Continuar
          </button>
        </>
      )}

      {step === 1 && (
        <>
          <h1>Custos fixos</h1>
          <p className="muted">O que você paga mesmo sem rodar. Isso entra na conta do lucro, dividido pelos dias trabalhados.</p>
          <div className="field">
            <span>O carro é…</span>
            <Chips
              value={car}
              onChange={setCar}
              options={[
                { value: 'alugado', label: 'Alugado' },
                { value: 'financiado', label: 'Financiado' },
                { value: 'quitado', label: 'Próprio quitado' },
              ]}
            />
          </div>
          {car !== 'quitado' && (
            <>
              <Field label={car === 'alugado' ? 'Valor do aluguel (R$)' : 'Valor da parcela (R$)'} value={carCost} onChange={setCarCost} kind="decimal" />
              <Chips
                value={carPeriod}
                onChange={setCarPeriod}
                options={[
                  { value: 'semanal', label: 'Por semana' },
                  { value: 'mensal', label: 'Por mês' },
                ]}
              />
            </>
          )}
          <Field label="Seguro por mês (R$)" value={insurance} onChange={setInsurance} kind="decimal" placeholder="0,00" />
          <Field label="Celular e internet por mês (R$)" value={phone} onChange={setPhone} kind="decimal" placeholder="0,00" />
          <Field label="Outros fixos por mês (R$)" value={other} onChange={setOther} kind="decimal" placeholder="IPVA rateado, licenciamento…" />
          <div className="card">
            <div className="row">
              <span className="muted">Total por semana</span>
              <span className="mid">{formatMoney(weeklyFixedCents(costs))}</span>
            </div>
          </div>
          <div className="btn-row">
            <button className="btn ghost" onClick={() => setStep(0)}>
              Voltar
            </button>
            <button className="btn primary" onClick={() => setStep(2)}>
              Continuar
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <h1>Seu trabalho</h1>
          <div className="field">
            <span>Em quais plataformas você roda?</span>
            <div className="chips">
              {platforms.map((p, i) => (
                <button
                  key={p.name}
                  type="button"
                  className={`chip ${p.active ? 'on' : ''}`}
                  onClick={() => setPlatforms(platforms.map((x, j) => (j === i ? { ...x, active: !x.active } : x)))}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
          <Field label="Quantos dias por semana você costuma rodar?" value={days} onChange={setDays} kind="numeric" />
          <Field label="Preço do combustível hoje (R$/litro)" value={fuelPrice} onChange={setFuelPrice} kind="decimal" placeholder="Ex.: 6,19" />
          <Field label="Meta de lucro por dia (R$)" value={goal} onChange={setGoal} kind="decimal" placeholder="Opcional" />
          <Field
            label="Reserva para manutenção (R$ por km)"
            value={wear}
            onChange={setWear}
            kind="decimal"
            hint={`Pneus, óleo, freios e revisões. R$ ${wear || '0'} por km em 1.000 km = ${formatMoney((parseMoneyToCents(wear) ?? 0) * 1000)}. Ajuste quando souber seus custos reais.`}
          />
          <div className="btn-row">
            <button className="btn ghost" onClick={() => setStep(1)}>
              Voltar
            </button>
            <button className="btn primary" disabled={!step3Ok} onClick={finish}>
              Começar
            </button>
          </div>
        </>
      )}
    </div>
  );
}

