import type { AppData } from '../data/hooks';
import { reminderStatus, summarizePeriod } from '../domain/calc';
import { addDays, dayKey, dayRange, formatTime, weekRange } from '../domain/dates';
import { formatDuration, formatKm, formatMoney, formatNumber, formatPerKm } from '../domain/format';
import { Progress, Stat, signClass } from '../ui/kit';
import { useNav } from '../ui/nav';
import { useNow } from '../ui/useNow';

export function Home({ data }: { data: AppData }) {
  const nav = useNav();
  const now = useNow();
  const { shifts, earnings, expenses, model, settings, openShift, vehicle, odometer, reminders } = data;

  const today = summarizePeriod(dayRange(now), shifts, earnings, expenses, model);
  const week = summarizePeriod(weekRange(now), shifts, earnings, expenses, model);
  const lastWeek = summarizePeriod(weekRange(addDays(now, -7)), shifts, earnings, expenses, model);

  const goal = settings.dailyGoalCents;
  const missing = goal - today.netCents;

  const alerts = reminders
    .map((r) => ({ r, s: reminderStatus(r, odometer) }))
    .sort((a, b) => a.s.remainingKm - b.s.remainingKm)
    .slice(0, 2);

  return (
    <div className="screen">
      <div className="topbar">
        <h1>{vehicle.name}</h1>
        <span className="pill">{formatKm(odometer)}</span>
      </div>

      {openShift ? (
        <div className="card">
          <div className="row">
            <span>
              Turno em andamento desde <b>{formatTime(openShift.startAt)}</b>
            </span>
            <span className="mid">{formatDuration(now.getTime() - new Date(openShift.startAt).getTime())}</span>
          </div>
          <button className="btn primary huge" onClick={() => nav.go({ name: 'endShift', shiftId: openShift.id! })}>
            Encerrar turno
          </button>
        </div>
      ) : (
        <button className="btn primary huge" onClick={() => nav.go({ name: 'startShift' })}>
          ▶ Iniciar turno
        </button>
      )}

      <button className="card highlight" style={{ border: 0, textAlign: 'left', cursor: 'pointer' }} onClick={() => nav.go({ name: 'daySummary', day: dayKey(now) })}>
        <h2>Lucro de hoje</h2>
        <div className={`big ${signClass(today.netCents)}`}>{formatMoney(today.netCents)}</div>
        <div className="small muted">
          Faturou {formatMoney(today.grossCents)} · custos {formatMoney(today.totalCostCents)} · {formatKm(today.km)}
        </div>
        {goal > 0 && (
          <>
            <Progress value={today.netCents / goal} />
            <div className="small">
              {missing > 0 ? (
                <>
                  Faltam <b>{formatMoney(missing)}</b> para a meta de {formatMoney(goal)}
                </>
              ) : (
                <b className="pos">Meta do dia batida! 🎉</b>
              )}
            </div>
          </>
        )}
        {today.shifts === 0 && <div className="small muted">Encerre um turno para ver o lucro do dia.</div>}
      </button>

      <div className="card">
        <h2>Esta semana</h2>
        <div className="row">
          <div className={`mid ${signClass(week.netCents)}`}>{formatMoney(week.netCents)}</div>
          <div className="small muted">
            {lastWeek.shifts > 0 ? <>semana passada: {formatMoney(lastWeek.netCents)}</> : `${week.workedDays} ${week.workedDays === 1 ? 'dia rodado' : 'dias rodados'}`}
          </div>
        </div>
        <div className="small muted">
          Faturou {formatMoney(week.grossCents)} em {formatKm(week.km)} e {formatNumber(week.hours, 1)} h
        </div>
      </div>

      <div className="grid3">
        <Stat label="Ganho/km" value={formatPerKm(week.grossPerKmCents)} />
        <Stat label="Custo/km" value={formatPerKm(week.costPerKmCents ?? model.variableCentsPerKm)} />
        <Stat
          label="Lucro/hora"
          value={week.netPerHourCents === null ? '—' : formatMoney(week.netPerHourCents)}
          className={week.netPerHourCents === null ? '' : signClass(week.netPerHourCents)}
        />
      </div>

      <div className="card">
        <div className="row">
          <h2>Manutenção</h2>
          <button className="icon-btn small" onClick={() => nav.go({ name: 'reminders' })}>
            ver todos ›
          </button>
        </div>
        {alerts.length === 0 && <div className="small muted">Nenhum lembrete cadastrado.</div>}
        {alerts.map(({ r, s }) => (
          <div key={r.id} className="list">
            <div className="row small">
              <span>{r.name}</span>
              <span className={s.state === 'vencido' ? 'neg' : s.state === 'proximo' ? 'warn' : 'muted'}>
                {s.remainingKm <= 0 ? `vencido há ${formatKm(-s.remainingKm)}` : `faltam ${formatKm(s.remainingKm)}`}
              </span>
            </div>
            <Progress value={s.progress} state={s.state} />
          </div>
        ))}
      </div>

      <div className="small muted" style={{ textAlign: 'center' }}>
        Consumo {formatNumber(model.kmPerLiter, 1)} km/l ({model.kmPerLiterSource === 'historico' ? 'real' : 'estimado'}) ·
        combustível {formatMoney(model.pricePerLiterCents)}/l
      </div>
    </div>
  );
}
