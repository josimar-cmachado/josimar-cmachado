import { useEffect, useRef, useState } from 'react';
import { exportBackup, exportUsage, importBackup, shareOrDownload } from '../data/backup';
import { db } from '../data/db';
import { track } from '../data/events';
import type { AppData } from '../data/hooks';
import { reminderStatus, summarizePeriod, weeklyFixedCents } from '../domain/calc';
import { addDays, monthRange, weekRange, type Range } from '../domain/dates';
import { centsToInput, formatKm, formatMoney, formatNumber, formatPerKm, parseDecimal, parseMoneyToCents } from '../domain/format';
import { FUEL_LABEL, type CostPeriod, type Fuel } from '../domain/types';
import { Breakdown } from './DaySummary';
import { Chips, Field, Progress, Stat, TopBar, signClass, toast } from '../ui/kit';
import { useNav, type Route } from '../ui/nav';

// ---------------------------------------------------------------------------
// Menu "Mais"
// ---------------------------------------------------------------------------

export function More({ data }: { data: AppData }) {
  const nav = useNav();
  const items: { icon: string; label: string; detail?: string; route: Route }[] = [
    { icon: '📊', label: 'Relatórios', detail: 'Semana, mês e plataformas', route: { name: 'reports' } },
    { icon: '🔧', label: 'Lembretes de manutenção', route: { name: 'reminders' } },
    { icon: '💸', label: 'Custos fixos', detail: `${formatMoney(weeklyFixedCents(data.fixedCosts))} por semana`, route: { name: 'costs' } },
    { icon: '🎯', label: 'Metas e parâmetros', route: { name: 'goals' } },
    { icon: '📱', label: 'Plataformas', route: { name: 'platforms' } },
    { icon: '🚗', label: 'Veículo', detail: data.vehicle.name, route: { name: 'vehicle' } },
    { icon: '💾', label: 'Backup, dados e feedback', route: { name: 'data' } },
  ];
  return (
    <div className="screen">
      <div className="topbar">
        <h1>Mais</h1>
      </div>
      <div className="list">
        {items.map((i) => (
          <button key={i.label} className="item" onClick={() => nav.go(i.route)}>
            <span className="ico">{i.icon}</span>
            <span className="main">
              <span className="title">{i.label}</span>
              {i.detail && (
                <>
                  <br />
                  <span className="small muted">{i.detail}</span>
                </>
              )}
            </span>
            <span className="muted">›</span>
          </button>
        ))}
      </div>
      <div className="card small muted">
        <b>Como o lucro é calculado</b>
        Lucro = faturamento − (km rodados × custo do combustível por km) − (km × reserva de manutenção) − custos fixos rateados por dia
        trabalhado − gastos do dia. Manutenções registradas saem da reserva e não são descontadas de novo.
      </div>
      <div className="small muted" style={{ textAlign: 'center' }}>
        RodaLucro · versão beta {__APP_VERSION__} · seus dados ficam só neste aparelho
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Relatórios
// ---------------------------------------------------------------------------

type ReportPeriod = 'semana' | 'semana_passada' | 'mes' | 'mes_passado';

export function Reports({ data }: { data: AppData }) {
  const [period, setPeriod] = useState<ReportPeriod>('semana');
  const now = new Date();
  const ranges: Record<ReportPeriod, Range> = {
    semana: weekRange(now),
    semana_passada: weekRange(addDays(now, -7)),
    mes: monthRange(now),
    mes_passado: monthRange(new Date(now.getFullYear(), now.getMonth() - 1, 15)),
  };
  const s = summarizePeriod(ranges[period], data.shifts, data.earnings, data.expenses, data.model);

  useEffect(() => {
    track('relatorio_visto', { periodo: period });
  }, [period]);

  // Últimas 8 semanas para a tendência.
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const r = weekRange(addDays(now, -7 * (7 - i)));
    return { start: r.start, s: summarizePeriod(r, data.shifts, data.earnings, data.expenses, data.model) };
  });
  const maxAbs = Math.max(1, ...weeks.map((w) => Math.abs(w.s.netCents)));

  return (
    <div className="screen no-tabs">
      <TopBar title="Relatórios" />
      <Chips
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'semana', label: 'Esta semana' },
          { value: 'semana_passada', label: 'Semana passada' },
          { value: 'mes', label: 'Este mês' },
          { value: 'mes_passado', label: 'Mês passado' },
        ]}
      />
      <div className="card highlight">
        <h2>Lucro do período</h2>
        <div className={`big ${signClass(s.netCents)}`}>{formatMoney(s.netCents)}</div>
        <div className="small muted">
          {s.workedDays} {s.workedDays === 1 ? 'dia' : 'dias'} · {formatKm(s.km)} · {formatNumber(s.hours, 1)} h · {s.rides > 0 ? `${s.rides} corridas` : 'corridas não informadas'}
        </div>
      </div>
      <div className="grid3">
        <Stat label="Ganho/km" value={formatPerKm(s.grossPerKmCents)} />
        <Stat label="Custo/km" value={formatPerKm(s.costPerKmCents)} />
        <Stat label="Lucro/hora" value={s.netPerHourCents === null ? '—' : formatMoney(s.netPerHourCents)} />
      </div>
      <div className="grid2">
        <Stat label="Lucro por dia" value={s.workedDays ? formatMoney(s.netCents / s.workedDays) : '—'} />
        <Stat label="Ganho por corrida" value={s.rides ? formatMoney(s.grossWithRidesCents / s.rides) : '—'} />
      </div>

      {s.byPlatform.size > 1 && (
        <div className="card">
          <h2>Comparativo de plataformas</h2>
          {[...s.byPlatform.entries()].map(([pid, v]) => {
            const p = data.platforms.find((x) => x.id === pid);
            return (
              <div key={pid} className="row small">
                <span>
                  <span className="platform-dot" style={{ background: p?.color }} />
                  {p?.name}
                </span>
                <span>
                  {formatNumber((v.grossCents / Math.max(1, s.grossCents)) * 100, 0)}% do faturamento
                  {v.rides > 0 && ` · ${formatMoney(v.grossCents / v.rides)}/corrida`}
                </span>
              </div>
            );
          })}
          <div className="small muted">O ganho por km de cada plataforma exige km separados por plataforma (próxima versão).</div>
        </div>
      )}

      <Breakdown s={s} data={data} />

      <div className="card">
        <h2>Últimas 8 semanas</h2>
        {weeks.map((w) => (
          <div key={w.start.toISOString()} className="row small" style={{ alignItems: 'center' }}>
            <span style={{ width: 48 }}>{w.start.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</span>
            <div style={{ flex: 1 }}>
              <div
                style={{
                  height: 10,
                  borderRadius: 6,
                  width: `${(Math.abs(w.s.netCents) / maxAbs) * 100}%`,
                  background: w.s.netCents >= 0 ? 'var(--green)' : 'var(--red)',
                }}
              />
            </div>
            <span style={{ width: 96, textAlign: 'right' }} className={signClass(w.s.netCents)}>
              {w.s.shifts ? formatMoney(w.s.netCents) : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Custos fixos
// ---------------------------------------------------------------------------

export function CostsSettings({ data }: { data: AppData }) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [period, setPeriod] = useState<CostPeriod>('mensal');
  const cents = parseMoneyToCents(amount);

  async function add() {
    if (!name.trim() || !cents) return;
    await db.fixedCosts.add({ name: name.trim(), amountCents: cents, period, active: true });
    setName('');
    setAmount('');
    toast('Custo adicionado');
  }

  return (
    <div className="screen no-tabs">
      <TopBar title="Custos fixos" />
      <div className="card">
        <div className="row">
          <span className="muted">Por semana</span>
          <b>{formatMoney(weeklyFixedCents(data.fixedCosts))}</b>
        </div>
        <div className="row">
          <span className="muted">Por dia trabalhado ({data.settings.workDaysPerWeek} dias/semana)</span>
          <b>{formatMoney(data.model.fixedPerDayCents)}</b>
        </div>
      </div>
      <div className="list">
        {data.fixedCosts.map((c) => (
          <div key={c.id} className="item" style={{ cursor: 'default' }}>
            <input type="checkbox" checked={c.active} onChange={(e) => db.fixedCosts.update(c.id!, { active: e.target.checked })} />
            <span className="main">
              <span className="title">{c.name}</span>
              <br />
              <span className="small muted">
                {formatMoney(c.amountCents)} por {c.period === 'semanal' ? 'semana' : 'mês'}
              </span>
            </span>
            <button className="icon-btn" aria-label="Excluir" onClick={() => confirm(`Excluir "${c.name}"?`) && db.fixedCosts.delete(c.id!)}>
              🗑
            </button>
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Adicionar custo</h2>
        <Field label="Nome" value={name} onChange={setName} placeholder="Ex.: IPVA, seguro APP…" />
        <Field label="Valor (R$)" value={amount} onChange={setAmount} kind="decimal" />
        <Chips
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'semanal', label: 'Por semana' },
            { value: 'mensal', label: 'Por mês' },
          ]}
        />
        <div className="small muted">Para um custo anual (como IPVA), divida por 12 e cadastre como mensal.</div>
        <button className="btn primary" disabled={!name.trim() || !cents} onClick={add}>
          Adicionar
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Metas e parâmetros
// ---------------------------------------------------------------------------

export function GoalsSettings({ data }: { data: AppData }) {
  const nav = useNav();
  const s = data.settings;
  const [days, setDays] = useState(String(s.workDaysPerWeek));
  const [goal, setGoal] = useState(s.dailyGoalCents ? centsToInput(s.dailyGoalCents) : '');
  const [wear, setWear] = useState(centsToInput(s.wearCentsPerKm));
  const [fuelPrice, setFuelPrice] = useState(centsToInput(s.fallbackFuelPriceCents));
  const daysNum = parseDecimal(days);
  const ok = daysNum !== null && daysNum >= 1 && daysNum <= 7;

  async function save() {
    if (!ok) return;
    await db.settings.update('main', {
      workDaysPerWeek: Math.round(daysNum!),
      dailyGoalCents: parseMoneyToCents(goal) ?? 0,
      wearCentsPerKm: parseMoneyToCents(wear) ?? 0,
      fallbackFuelPriceCents: parseMoneyToCents(fuelPrice) ?? s.fallbackFuelPriceCents,
    });
    track('meta_definida', { tem_meta: (parseMoneyToCents(goal) ?? 0) > 0 });
    toast('Salvo');
    nav.back();
  }

  return (
    <div className="screen no-tabs">
      <TopBar title="Metas e parâmetros" />
      <Field label="Meta de lucro por dia (R$)" value={goal} onChange={setGoal} kind="decimal" placeholder="Sem meta" />
      <Field
        label="Dias trabalhados por semana"
        value={days}
        onChange={setDays}
        kind="numeric"
        error={ok ? null : 'Entre 1 e 7.'}
        hint="Usado para dividir os custos fixos por dia."
      />
      <Field
        label="Reserva de manutenção (R$ por km)"
        value={wear}
        onChange={setWear}
        kind="decimal"
        hint="Pneus, óleo, freios, suspensão e revisões, divididos pelos km que cada item dura."
      />
      <Field
        label="Preço do combustível (R$/litro)"
        value={fuelPrice}
        onChange={setFuelPrice}
        kind="decimal"
        hint={
          data.model.pricePerLiterSource === 'historico'
            ? `Hoje o app usa o preço médio dos seus abastecimentos: ${formatMoney(data.model.pricePerLiterCents)}/l.`
            : 'Usado até você registrar abastecimentos.'
        }
      />
      <button className="btn primary huge" disabled={!ok} onClick={save}>
        Salvar
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Plataformas
// ---------------------------------------------------------------------------

export function PlatformsSettings({ data }: { data: AppData }) {
  const [name, setName] = useState('');
  return (
    <div className="screen no-tabs">
      <TopBar title="Plataformas" />
      <div className="small muted">As plataformas ativas aparecem ao encerrar o turno.</div>
      <div className="list">
        {data.platforms.map((p) => (
          <label key={p.id} className="toggle">
            <span>
              <span className="platform-dot" style={{ background: p.color }} />
              {p.name}
            </span>
            <input type="checkbox" checked={p.active} onChange={(e) => db.platforms.update(p.id!, { active: e.target.checked })} />
          </label>
        ))}
      </div>
      <div className="card">
        <Field label="Nova plataforma" value={name} onChange={setName} placeholder="Ex.: Entregas, Lalamove…" />
        <button
          className="btn primary"
          disabled={!name.trim()}
          onClick={async () => {
            await db.platforms.add({ name: name.trim(), color: '#94a3b8', active: true });
            setName('');
          }}
        >
          Adicionar
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Veículo
// ---------------------------------------------------------------------------

export function VehicleSettings({ data }: { data: AppData }) {
  const nav = useNav();
  const v = data.vehicle;
  const [name, setName] = useState(v.name);
  const [kml, setKml] = useState(formatNumber(v.estimatedKmPerLiter, 1));
  const [fuels, setFuels] = useState<Fuel[]>(v.fuels);
  const kmlNum = parseDecimal(kml);
  const ok = name.trim() !== '' && kmlNum !== null && kmlNum > 0 && fuels.length > 0;

  return (
    <div className="screen no-tabs">
      <TopBar title="Veículo" />
      <Field label="Apelido" value={name} onChange={setName} />
      <div className="field">
        <span>Combustíveis que usa</span>
        <div className="chips">
          {(Object.keys(FUEL_LABEL) as Fuel[]).map((f) => (
            <button
              key={f}
              type="button"
              className={`chip ${fuels.includes(f) ? 'on' : ''}`}
              onClick={() => setFuels(fuels.includes(f) ? fuels.filter((x) => x !== f) : [...fuels, f])}
            >
              {FUEL_LABEL[f]}
            </button>
          ))}
        </div>
      </div>
      <Field
        label="Consumo estimado (km/l)"
        value={kml}
        onChange={setKml}
        kind="decimal"
        hint={
          data.model.kmPerLiterSource === 'historico'
            ? `O app já usa seu consumo real: ${formatNumber(data.model.kmPerLiter, 1)} km/l.`
            : 'Usado até haver dois abastecimentos de tanque cheio.'
        }
      />
      <div className="small muted">Odômetro atual: {formatKm(data.odometer)} (atualizado pelos turnos e abastecimentos).</div>
      <button
        className="btn primary huge"
        disabled={!ok}
        onClick={async () => {
          await db.vehicles.update(v.id!, { name: name.trim(), estimatedKmPerLiter: kmlNum!, fuels });
          toast('Salvo');
          nav.back();
        }}
      >
        Salvar
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Lembretes
// ---------------------------------------------------------------------------

export function RemindersScreen({ data }: { data: AppData }) {
  const [name, setName] = useState('');
  const [interval, setIntervalKm] = useState('');
  const [last, setLast] = useState(String(data.odometer));
  const intervalNum = parseDecimal(interval);
  const lastNum = parseDecimal(last);

  async function done(id: number) {
    await db.reminders.update(id, { lastKm: data.odometer });
    track('lembrete_feito');
    toast(`Registrado em ${formatKm(data.odometer)}`);
  }

  return (
    <div className="screen no-tabs">
      <TopBar title="Manutenção" />
      <div className="small muted">Odômetro atual: {formatKm(data.odometer)}</div>
      <div className="list">
        {data.reminders.map((r) => {
          const s = reminderStatus(r, data.odometer);
          return (
            <div key={r.id} className="card">
              <div className="row">
                <b>{r.name}</b>
                <span className={s.state === 'vencido' ? 'neg' : s.state === 'proximo' ? 'warn' : 'muted'}>
                  {s.remainingKm <= 0 ? `vencido há ${formatKm(-s.remainingKm)}` : `faltam ${formatKm(s.remainingKm)}`}
                </span>
              </div>
              <Progress value={s.progress} state={s.state} />
              <div className="small muted">
                A cada {formatKm(r.intervalKm)} · última em {formatKm(r.lastKm)} · próxima em {formatKm(s.nextKm)}
              </div>
              <div className="btn-row">
                <button className="btn" onClick={() => done(r.id!)}>
                  Feito hoje
                </button>
                <button className="btn ghost" onClick={() => confirm(`Excluir "${r.name}"?`) && db.reminders.delete(r.id!)}>
                  Excluir
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="card">
        <h2>Novo lembrete</h2>
        <Field label="O quê" value={name} onChange={setName} placeholder="Ex.: Pastilhas de freio" />
        <div className="grid2">
          <Field label="A cada (km)" value={interval} onChange={setIntervalKm} kind="numeric" />
          <Field label="Última vez em (km)" value={last} onChange={setLast} kind="numeric" />
        </div>
        <button
          className="btn primary"
          disabled={!name.trim() || !intervalNum || lastNum === null}
          onClick={async () => {
            await db.reminders.add({ vehicleId: data.vehicle.id!, name: name.trim(), intervalKm: Math.round(intervalNum!), lastKm: Math.round(lastNum!) });
            setName('');
            setIntervalKm('');
            toast('Lembrete criado');
          }}
        >
          Adicionar
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Backup, dados de uso e feedback
// ---------------------------------------------------------------------------

export function DataScreen() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState('');
  const stamp = new Date().toISOString().slice(0, 10);

  async function sendFeedback() {
    const text = `Feedback RodaLucro (beta ${__APP_VERSION__}):\n\n${feedback.trim()}`;
    track('feedback_enviado', { tamanho: feedback.trim().length });
    if (navigator.share) {
      try {
        await navigator.share({ text });
      } catch {
        return;
      }
    } else {
      await navigator.clipboard?.writeText(text);
      toast('Texto copiado. Cole na conversa com a equipe.');
    }
    setFeedback('');
  }

  return (
    <div className="screen no-tabs">
      <TopBar title="Backup, dados e feedback" />

      <div className="card">
        <h2>Feedback</h2>
        <div className="small muted">Travou em algo? Achou um número estranho? Sentiu falta de alguma coisa? Conta pra gente.</div>
        <label className="field">
          <textarea rows={4} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Escreva aqui…" />
        </label>
        <button className="btn primary" disabled={!feedback.trim()} onClick={sendFeedback}>
          Enviar feedback
        </button>
      </div>

      <div className="card">
        <h2>Backup</h2>
        <div className="small muted">
          Seus dados ficam apenas neste aparelho. Faça um backup toda semana e guarde o arquivo (WhatsApp, Drive, e-mail).
        </div>
        <button
          className="btn"
          onClick={async () => {
            await shareOrDownload(await exportBackup(), `rodalucro-backup-${stamp}.json`);
            track('backup_exportado');
          }}
        >
          Salvar backup
        </button>
        <button className="btn ghost" onClick={() => fileRef.current?.click()}>
          Restaurar backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f || !confirm('Restaurar vai substituir todos os dados atuais por este backup. Continuar?')) return;
            try {
              await importBackup(f);
              toast('Backup restaurado');
            } catch (err) {
              alert((err as Error).message);
            }
          }}
        />
      </div>

      <div className="card">
        <h2>Teste beta</h2>
        <div className="small muted">
          Este arquivo contém só como você usa o app (quais telas e quando), sem valores de ganhos ou gastos. Envie para a equipe quando
          pedirmos.
        </div>
        <button className="btn" onClick={async () => shareOrDownload(await exportUsage(), `rodalucro-uso-${stamp}.json`)}>
          Enviar dados de uso
        </button>
      </div>

      <button
        className="btn danger"
        onClick={async () => {
          if (!confirm('Apagar TODOS os dados deste aparelho? Isso não pode ser desfeito.')) return;
          if (!confirm('Tem certeza? Faça um backup antes, se quiser guardar seu histórico.')) return;
          await db.delete();
          location.reload();
        }}
      >
        Apagar todos os dados
      </button>
    </div>
  );
}
