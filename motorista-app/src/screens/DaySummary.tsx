import { useEffect } from 'react';
import { track } from '../data/events';
import type { AppData } from '../data/hooks';
import { summarizePeriod, type PeriodSummary } from '../domain/calc';
import { addDays, dayKey, dayRange, formatTime } from '../domain/dates';
import { formatDuration, formatKm, formatMoney, formatNumber, formatPerKm } from '../domain/format';
import { Stat, TopBar, signClass } from '../ui/kit';
import { useNav } from '../ui/nav';

function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function Breakdown({ s, data }: { s: PeriodSummary; data: AppData }) {
  return (
    <>
      <div className="card">
        <h2>Faturamento</h2>
        {[...s.byPlatform.entries()].map(([pid, v]) => {
          const p = data.platforms.find((x) => x.id === pid);
          return (
            <div key={pid} className="row">
              <span>
                <span className="platform-dot" style={{ background: p?.color }} />
                {p?.name ?? 'Plataforma'} {v.rides > 0 && <span className="muted small">· {v.rides} corridas</span>}
              </span>
              <span>{formatMoney(v.grossCents)}</span>
            </div>
          );
        })}
        <div className="row">
          <b>Total</b>
          <b>{formatMoney(s.grossCents)}</b>
        </div>
      </div>
      <div className="card">
        <h2>Custos</h2>
        <div className="row">
          <span>Combustível ({formatKm(s.km)})</span>
          <span className="neg">−{formatMoney(s.fuelCents)}</span>
        </div>
        <div className="row">
          <span>Reserva de manutenção</span>
          <span className="neg">−{formatMoney(s.wearCents)}</span>
        </div>
        <div className="row">
          <span>Custos fixos ({s.workedDays} dia{s.workedDays === 1 ? '' : 's'})</span>
          <span className="neg">−{formatMoney(s.fixedCents)}</span>
        </div>
        <div className="row">
          <span>Gastos do dia a dia</span>
          <span className="neg">−{formatMoney(s.dayExpensesCents)}</span>
        </div>
        <div className="small muted">
          O combustível é calculado pelos km rodados × seu custo por km, e não pela data em que você abasteceu. Assim o dia em que você
          enche o tanque não parece prejuízo.
        </div>
      </div>
    </>
  );
}

export function DaySummary({ data, day, justClosed }: { data: AppData; day: string; justClosed?: boolean }) {
  const nav = useNav();
  const date = parseDay(day);
  const s = summarizePeriod(dayRange(date), data.shifts, data.earnings, data.expenses, data.model);
  const dayShifts = data.shifts.filter((x) => dayKey(x.startAt) === day);

  // Média dos dias trabalhados nos 30 dias anteriores, para comparação.
  const prev = summarizePeriod({ start: addDays(date, -30), end: date }, data.shifts, data.earnings, data.expenses, data.model);
  const avgNet = prev.workedDays > 0 ? prev.netCents / prev.workedDays : null;
  const diff = avgNet !== null && avgNet !== 0 ? (s.netCents - avgNet) / Math.abs(avgNet) : null;

  useEffect(() => {
    track('resumo_dia_visto', { apos_encerrar: !!justClosed });
  }, [justClosed]);

  return (
    <div className="screen no-tabs">
      <TopBar title={date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })} />

      <div className="card highlight">
        <h2>{justClosed ? 'Lucro de hoje até agora' : 'Lucro do dia'}</h2>
        <div className={`big ${signClass(s.netCents)}`}>{formatMoney(s.netCents)}</div>
        {diff !== null && s.shifts > 0 && (
          <div className="small">
            <span className={signClass(diff)}>
              {diff >= 0 ? '▲' : '▼'} {formatNumber(Math.abs(diff) * 100, 0)}%
            </span>{' '}
            em relação à sua média dos últimos 30 dias ({formatMoney(avgNet!)})
          </div>
        )}
        {data.settings.dailyGoalCents > 0 && (
          <div className="small">
            Meta: {formatMoney(data.settings.dailyGoalCents)} ·{' '}
            {s.netCents >= data.settings.dailyGoalCents ? <b className="pos">batida!</b> : <>faltam {formatMoney(data.settings.dailyGoalCents - s.netCents)}</>}
          </div>
        )}
      </div>

      <div className="grid3">
        <Stat label="Ganho/km" value={formatPerKm(s.grossPerKmCents)} />
        <Stat label="Custo/km" value={formatPerKm(s.costPerKmCents)} />
        <Stat label="Lucro/hora" value={s.netPerHourCents === null ? '—' : formatMoney(s.netPerHourCents)} className={signClass(s.netPerHourCents ?? 0)} />
      </div>

      <Breakdown s={s} data={data} />

      <div className="card">
        <h2>Turnos</h2>
        {dayShifts.map((sh) => (
          <button key={sh.id} className="item" onClick={() => nav.go({ name: 'editShift', shiftId: sh.id! })}>
            <span className="ico">🚗</span>
            <span className="main">
              <span className="title">
                {formatTime(sh.startAt)} – {sh.endAt ? formatTime(sh.endAt) : 'em andamento'}
              </span>
              <br />
              <span className="small muted">
                {sh.endKm !== undefined ? `${formatKm(sh.endKm - sh.startKm)} · ${formatDuration(new Date(sh.endAt!).getTime() - new Date(sh.startAt).getTime())}` : ''}
              </span>
            </span>
            <span className="muted">editar ›</span>
          </button>
        ))}
      </div>

      {justClosed && (
        <button className="btn primary" onClick={() => nav.back()}>
          Concluir
        </button>
      )}
    </div>
  );
}
