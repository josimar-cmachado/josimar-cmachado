import { useState } from 'react';
import type { AppData } from '../data/hooks';
import { consumptionSegments, summarizePeriod } from '../domain/calc';
import { dayKey, dayRange, formatDayLabel, weekRange } from '../domain/dates';
import { formatKm, formatMoney, formatNumber } from '../domain/format';
import { EXPENSE_LABEL, FUEL_LABEL } from '../domain/types';
import { Chips, signClass } from '../ui/kit';
import { useNav } from '../ui/nav';

type Tab = 'dias' | 'abastecimentos' | 'gastos';

export function History({ data }: { data: AppData }) {
  const [tab, setTab] = useState<Tab>('dias');
  return (
    <div className="screen">
      <div className="topbar">
        <h1>Histórico</h1>
      </div>
      <Chips
        value={tab}
        onChange={setTab}
        options={[
          { value: 'dias', label: 'Dias' },
          { value: 'abastecimentos', label: 'Abastecimentos' },
          { value: 'gastos', label: 'Gastos' },
        ]}
      />
      {tab === 'dias' && <Days data={data} />}
      {tab === 'abastecimentos' && <FuelList data={data} />}
      {tab === 'gastos' && <ExpenseList data={data} />}
    </div>
  );
}

function Days({ data }: { data: AppData }) {
  const nav = useNav();
  const days = [...new Set(data.shifts.map((s) => dayKey(s.startAt)))].sort().reverse();
  if (days.length === 0) return <div className="empty">Nenhum turno ainda. Toque em "Iniciar turno" na tela inicial.</div>;

  const weeks = new Map<string, string[]>();
  for (const d of days) {
    const wk = dayKey(weekRange(parse(d)).start);
    weeks.set(wk, [...(weeks.get(wk) ?? []), d]);
  }

  return (
    <div className="list">
      {[...weeks.entries()].map(([wk, ds]) => {
        const w = summarizePeriod(weekRange(parse(wk)), data.shifts, data.earnings, data.expenses, data.model);
        return (
          <div key={wk} className="list">
            <div className="group-head">
              <span>Semana de {parse(wk).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</span>
              <span className={signClass(w.netCents)}>{formatMoney(w.netCents)}</span>
            </div>
            {ds.map((d) => {
              const s = summarizePeriod(dayRange(parse(d)), data.shifts, data.earnings, data.expenses, data.model);
              const open = data.shifts.some((x) => dayKey(x.startAt) === d && !x.endAt);
              return (
                <button key={d} className="item" onClick={() => nav.go({ name: 'daySummary', day: d })}>
                  <span className="ico">📅</span>
                  <span className="main">
                    <span className="title">{formatDayLabel(parse(d).toISOString())}</span>
                    <br />
                    <span className="small muted">
                      {formatMoney(s.grossCents)} faturado · {formatKm(s.km)}
                      {open ? ' · turno aberto' : ''}
                    </span>
                  </span>
                  <span className={`mid ${signClass(s.netCents)}`}>{formatMoney(s.netCents)}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function FuelList({ data }: { data: AppData }) {
  const nav = useNav();
  const segs = consumptionSegments(data.fuelLogs);
  const byEndKm = new Map(segs.map((s) => [s.toKm, s]));
  const logs = [...data.fuelLogs].reverse();
  if (logs.length === 0) return <div className="empty">Nenhum abastecimento registrado.</div>;
  return (
    <div className="list">
      {logs.map((f) => {
        const seg = f.fullTank ? byEndKm.get(f.km) : undefined;
        return (
          <button key={f.id} className="item" onClick={() => nav.go({ name: 'fuel', id: f.id })}>
            <span className="ico">⛽</span>
            <span className="main">
              <span className="title">{formatMoney(f.totalCents)}</span>{' '}
              <span className="small muted">
                {formatNumber(f.liters, 2)} L {FUEL_LABEL[f.fuel]}
              </span>
              <br />
              <span className="small muted">
                {formatDayLabel(f.at)} · {formatKm(f.km)} · {f.fullTank ? 'tanque cheio' : 'parcial'}
              </span>
            </span>
            <span className="small">{seg ? `${formatNumber(seg.kmPerLiter, 1)} km/l` : f.missedPrevious ? 'sem consumo' : ''}</span>
          </button>
        );
      })}
    </div>
  );
}

function ExpenseList({ data }: { data: AppData }) {
  const nav = useNav();
  const list = [...data.expenses].reverse();
  if (list.length === 0) return <div className="empty">Nenhum gasto registrado.</div>;
  return (
    <div className="list">
      {list.map((x) => (
        <button key={x.id} className="item" onClick={() => nav.go({ name: 'expense', id: x.id })}>
          <span className="ico">🧾</span>
          <span className="main">
            <span className="title">{EXPENSE_LABEL[x.category]}</span>
            <br />
            <span className="small muted">
              {formatDayLabel(x.at)}
              {x.note ? ` · ${x.note}` : ''}
            </span>
          </span>
          <span>{formatMoney(x.amountCents)}</span>
        </button>
      ))}
    </div>
  );
}

function parse(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}
