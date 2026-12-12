import { useEffect, useRef, useState } from 'react';
import { track } from '../data/events';
import type { AppData } from '../data/hooks';
import { averageKmPerWorkedDay, checkRide } from '../domain/calc';
import { formatKm, formatMoney, formatPerKm, parseDecimal, parseMoneyToCents } from '../domain/format';
import { Field, Stat, signClass } from '../ui/kit';

const VERDICT_TEXT = {
  vale: '✅ Vale a pena',
  nao_cobre_fixos: '⚠️ Paga a gasolina, mas não os custos fixos',
  prejuizo: '⛔ Prejuízo: não paga nem o combustível',
};

export function Calculator({ data }: { data: AppData }) {
  const [value, setValue] = useState('');
  const [pickup, setPickup] = useState('');
  const [trip, setTrip] = useState('');
  const tracked = useRef(false);

  const v = parseMoneyToCents(value);
  const p = parseDecimal(pickup) ?? 0;
  const t = parseDecimal(trip);
  const avgKm = averageKmPerWorkedDay(data.shifts.slice(-60));
  const r = v !== null && t !== null && p + t > 0 ? checkRide(v, p, t, data.model, avgKm) : null;

  useEffect(() => {
    if (r && !tracked.current) {
      tracked.current = true;
      track('calculadora_usada', { veredito: r.verdict });
    }
  }, [r]);

  const minFor = (km: number) => formatMoney(km * data.model.variableCentsPerKm);
  const breakEven = data.model.variableCentsPerKm + data.model.fixedPerDayCents / Math.max(1, avgKm);

  return (
    <div className="screen">
      <div className="topbar">
        <h1>Vale a pena?</h1>
        {(value || pickup || trip) && (
          <button
            className="icon-btn small"
            onClick={() => {
              setValue('');
              setPickup('');
              setTrip('');
              tracked.current = false;
            }}
          >
            limpar
          </button>
        )}
      </div>
      <Field label="Valor da corrida (R$)" value={value} onChange={setValue} kind="decimal" autoFocus />
      <div className="grid2">
        <Field label="Até o passageiro (km)" value={pickup} onChange={setPickup} kind="decimal" placeholder="0" />
        <Field label="Da viagem (km)" value={trip} onChange={setTrip} kind="decimal" />
      </div>

      {r && (
        <>
          <div className={`verdict ${r.verdict}`}>{VERDICT_TEXT[r.verdict]}</div>
          <div className="grid3">
            <Stat label="Por km" value={formatPerKm(r.perKmCents)} />
            <Stat label="Custo" value={formatMoney(r.variableCostCents)} />
            <Stat label="Sobra" value={formatMoney(r.profitCents)} className={signClass(r.profitCents)} />
          </div>
          <div className="small muted">
            {formatKm(r.totalKm)} no total. Para valer a pena, a corrida precisa pagar pelo menos {formatPerKm(r.breakEvenPerKmCents)}.
          </div>
        </>
      )}

      <div className="card">
        <h2>Seus números</h2>
        <div className="row small">
          <span>Custo para rodar (combustível + manutenção)</span>
          <b>{formatPerKm(data.model.variableCentsPerKm)}</b>
        </div>
        <div className="row small">
          <span>Mínimo para cobrir também os fixos</span>
          <b>{formatPerKm(breakEven)}</b>
        </div>
        <div className="row small">
          <span>Uma corrida de 10 km cobre o custo de rodar a partir de</span>
          <b>{minFor(10)}</b>
        </div>
        <div className="small muted">
          Os fixos por km usam sua média de {formatKm(avgKm)} por dia trabalhado.
        </div>
      </div>
    </div>
  );
}
