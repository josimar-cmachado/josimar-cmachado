import { useEffect, useRef, useState } from 'react';
import { db } from '../data/db';
import { track } from '../data/events';
import type { AppData } from '../data/hooks';
import { dayKey, fromLocalInput, toLocalInput } from '../domain/dates';
import { centsToInput, formatKm, formatMoney, parseDecimal, parseMoneyToCents } from '../domain/format';
import { EXPENSE_LABEL, type ExpenseCategory, type Shift } from '../domain/types';
import { Field, TopBar, toast } from '../ui/kit';
import { useNav } from '../ui/nav';

// ---------------------------------------------------------------------------
// Iniciar turno
// ---------------------------------------------------------------------------

export function StartShift({ data }: { data: AppData }) {
  const nav = useNav();
  const [km, setKm] = useState(String(data.odometer));
  const [adjust, setAdjust] = useState(false);
  const [at, setAt] = useState(toLocalInput(new Date().toISOString()));
  const kmNum = parseDecimal(km);
  const lastClosed = [...data.shifts].reverse().find((s) => s.endKm !== undefined);
  const gap = kmNum !== null && lastClosed?.endKm !== undefined ? kmNum - lastClosed.endKm : 0;

  async function start() {
    if (kmNum === null) return;
    await db.shifts.add({ vehicleId: data.vehicle.id!, startAt: adjust ? fromLocalInput(at) : new Date().toISOString(), startKm: Math.round(kmNum) });
    track('turno_iniciado', { horario_ajustado: adjust });
    toast('Turno iniciado. Bom trabalho!');
    nav.back();
  }

  return (
    <div className="screen no-tabs">
      <TopBar title="Iniciar turno" />
      <Field
        label="Quilometragem agora"
        value={km}
        onChange={setKm}
        kind="numeric"
        autoFocus
        hint={
          gap > 0
            ? `${formatKm(gap)} rodados fora de turno desde o último (uso pessoal não entra no lucro).`
            : 'Confira no painel do carro.'
        }
        error={kmNum === null ? 'Informe a quilometragem.' : null}
      />
      {adjust ? (
        <label className="field">
          <span>Início do turno</span>
          <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
        </label>
      ) : (
        <button className="btn ghost" onClick={() => setAdjust(true)}>
          Esqueci de iniciar: ajustar horário
        </button>
      )}
      <button className="btn primary huge" disabled={kmNum === null} onClick={start}>
        Iniciar agora
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Encerrar / editar turno
// ---------------------------------------------------------------------------

interface EarningRow {
  platformId: number;
  amount: string;
  rides: string;
}

interface ExpenseRow {
  category: ExpenseCategory;
  amount: string;
}

const QUICK_EXPENSES: ExpenseCategory[] = ['alimentacao', 'lavagem', 'estacionamento', 'pedagio', 'outros'];

export function ShiftForm({ data, shiftId, mode }: { data: AppData; shiftId: number; mode: 'end' | 'edit' }) {
  const nav = useNav();
  const shift = data.shifts.find((s) => s.id === shiftId);
  const openedAt = useRef(Date.now());
  const saved = useRef(false);

  const platforms = data.platforms.filter(
    (p) => p.active || data.earnings.some((e) => e.shiftId === shiftId && e.platformId === p.id),
  );

  const [startKm, setStartKm] = useState(String(shift?.startKm ?? ''));
  const [endKm, setEndKm] = useState(shift?.endKm !== undefined ? String(shift.endKm) : '');
  const [startAt, setStartAt] = useState(shift ? toLocalInput(shift.startAt) : '');
  const [endAt, setEndAt] = useState(toLocalInput(shift?.endAt ?? new Date().toISOString()));
  const [showTimes, setShowTimes] = useState(mode === 'edit');
  const [rows, setRows] = useState<EarningRow[]>(() =>
    platforms.map((p) => {
      const e = data.earnings.find((x) => x.shiftId === shiftId && x.platformId === p.id);
      return { platformId: p.id!, amount: e ? centsToInput(e.amountCents) : '', rides: e?.rides ? String(e.rides) : '' };
    }),
  );
  const [extra, setExtra] = useState<ExpenseRow[]>([]);

  useEffect(() => {
    if (mode !== 'end') return;
    return () => {
      if (!saved.current) track('encerramento_abandonado', { ms: Date.now() - openedAt.current });
    };
  }, [mode]);

  if (!shift) return <div className="screen no-tabs"><TopBar title="Turno" /><div className="empty">Turno não encontrado.</div></div>;

  const startKmNum = parseDecimal(startKm);
  const endKmNum = parseDecimal(endKm);
  const kmError =
    endKmNum === null ? 'Informe a quilometragem final.' : startKmNum !== null && endKmNum < startKmNum ? 'Menor que a quilometragem inicial.' : null;
  const driven = startKmNum !== null && endKmNum !== null ? endKmNum - startKmNum : 0;
  const unusual = driven > 1000;
  const gross = rows.reduce((s, r) => s + (parseMoneyToCents(r.amount) ?? 0), 0);
  const startIso = showTimes && startAt ? fromLocalInput(startAt) : shift.startAt;
  const endIso = showTimes ? fromLocalInput(endAt) : mode === 'end' ? new Date().toISOString() : shift.endAt!;
  const timeError = new Date(endIso) <= new Date(startIso) ? 'O fim precisa ser depois do início.' : null;

  async function save() {
    if (kmError || timeError || startKmNum === null || endKmNum === null) return;
    const updated: Shift = { ...shift!, startKm: Math.round(startKmNum), endKm: Math.round(endKmNum), startAt: startIso, endAt: endIso };
    await db.transaction('rw', [db.shifts, db.earnings, db.expenses], async () => {
      await db.shifts.put(updated);
      await db.earnings.where('shiftId').equals(shiftId).delete();
      await db.earnings.bulkAdd(
        rows
          .map((r) => ({ shiftId, platformId: r.platformId, amountCents: parseMoneyToCents(r.amount) ?? 0, rides: parseDecimal(r.rides) ?? undefined }))
          .filter((e) => e.amountCents > 0),
      );
      const exps = extra
        .map((x) => ({ vehicleId: data.vehicle.id!, at: endIso, category: x.category, amountCents: parseMoneyToCents(x.amount) ?? 0 }))
        .filter((x) => x.amountCents > 0);
      if (exps.length) await db.expenses.bulkAdd(exps);
    });
    saved.current = true;
    if (mode === 'end') {
      track('turno_encerrado', {
        ms_preenchimento: Date.now() - openedAt.current,
        plataformas: rows.filter((r) => parseMoneyToCents(r.amount)).length,
        com_corridas: rows.some((r) => r.rides !== ''),
        gastos: extra.length,
        horario_ajustado: showTimes,
      });
      nav.replace({ name: 'daySummary', day: dayKey(startIso), justClosed: true });
    } else {
      track('registro_editado', { tipo: 'turno' });
      toast('Turno atualizado');
      nav.back();
    }
  }

  async function remove() {
    if (!confirm('Excluir este turno e os ganhos dele?')) return;
    await db.transaction('rw', [db.shifts, db.earnings], async () => {
      await db.earnings.where('shiftId').equals(shiftId).delete();
      await db.shifts.delete(shiftId);
    });
    saved.current = true;
    track('registro_excluido', { tipo: 'turno' });
    toast('Turno excluído');
    nav.back();
  }

  return (
    <div className="screen no-tabs">
      <TopBar title={mode === 'end' ? 'Encerrar turno' : 'Editar turno'} />

      {mode === 'edit' && <Field label="Quilometragem inicial" value={startKm} onChange={setStartKm} kind="numeric" />}
      <Field
        label="Quilometragem final"
        value={endKm}
        onChange={setEndKm}
        kind="numeric"
        autoFocus={mode === 'end'}
        placeholder={`Início: ${shift.startKm}`}
        error={endKm !== '' ? kmError : null}
        hint={driven > 0 ? `${formatKm(driven)} rodados neste turno${unusual ? '. Confira, parece muito.' : ''}` : `Início do turno: ${formatKm(shift.startKm)}`}
      />

      <div className="card">
        <h2>Quanto você faturou</h2>
        {rows.map((r, i) => {
          const p = data.platforms.find((x) => x.id === r.platformId)!;
          return (
            <div key={r.platformId} className="grid2" style={{ gridTemplateColumns: '2fr 1fr' }}>
              <Field
                label={p.name}
                value={r.amount}
                onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: v } : x)))}
                kind="decimal"
                placeholder="R$ 0,00"
              />
              <Field
                label="Corridas"
                value={r.rides}
                onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, rides: v } : x)))}
                kind="numeric"
                placeholder="opc."
              />
            </div>
          );
        })}
        <div className="row">
          <span className="muted">Total</span>
          <span className="mid">{formatMoney(gross)}</span>
        </div>
      </div>

      {mode === 'end' && (
        <div className="card">
          <h2>Gastos de hoje (opcional)</h2>
          {extra.map((x, i) => (
            <div key={i} className="grid2" style={{ alignItems: 'end' }}>
              <label className="field">
                <span>Tipo</span>
                <select value={x.category} onChange={(e) => setExtra(extra.map((y, j) => (j === i ? { ...y, category: e.target.value as ExpenseCategory } : y)))}>
                  {QUICK_EXPENSES.map((c) => (
                    <option key={c} value={c}>
                      {EXPENSE_LABEL[c]}
                    </option>
                  ))}
                </select>
              </label>
              <Field label="Valor" value={x.amount} onChange={(v) => setExtra(extra.map((y, j) => (j === i ? { ...y, amount: v } : y)))} kind="decimal" />
            </div>
          ))}
          <button className="btn ghost" onClick={() => setExtra([...extra, { category: 'alimentacao', amount: '' }])}>
            + Adicionar gasto
          </button>
          <div className="small muted">Abasteceu? Registre pelo botão + para o app calcular seu consumo real.</div>
        </div>
      )}

      {showTimes ? (
        <div className="list">
          <label className="field">
            <span>Início</span>
            <input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          </label>
          <label className="field">
            <span>Fim</span>
            <input type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
          </label>
        </div>
      ) : (
        <button className="btn ghost" onClick={() => setShowTimes(true)}>
          Ajustar horários
        </button>
      )}
      {timeError && <div className="small neg">{timeError}</div>}

      <button className="btn primary huge" disabled={!!kmError || !!timeError} onClick={save}>
        {mode === 'end' ? 'Encerrar e ver o lucro' : 'Salvar'}
      </button>
      {mode === 'edit' && (
        <button className="btn danger" onClick={remove}>
          Excluir turno
        </button>
      )}
    </div>
  );
}
