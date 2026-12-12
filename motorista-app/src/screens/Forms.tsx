import { useState } from 'react';
import { db } from '../data/db';
import { track } from '../data/events';
import type { AppData } from '../data/hooks';
import { completeFuelFields, consumptionSegments } from '../domain/calc';
import { fromLocalInput, toLocalInput } from '../domain/dates';
import { centsToInput, formatMoney, formatNumber, parseDecimal, parseMoneyToCents } from '../domain/format';
import { EXPENSE_LABEL, FUEL_LABEL, type ExpenseCategory, type Fuel } from '../domain/types';
import { Chips, Field, Toggle, TopBar, toast } from '../ui/kit';
import { useNav } from '../ui/nav';

// ---------------------------------------------------------------------------
// Abastecimento
// ---------------------------------------------------------------------------

export function FuelForm({ data, id }: { data: AppData; id?: number }) {
  const nav = useNav();
  const existing = id !== undefined ? data.fuelLogs.find((f) => f.id === id) : undefined;
  const last = data.fuelLogs[data.fuelLogs.length - 1];

  const [km, setKm] = useState(existing ? String(existing.km) : String(data.odometer));
  const [fuel, setFuel] = useState<Fuel>(existing?.fuel ?? last?.fuel ?? data.vehicle.fuels[0]);
  const [total, setTotal] = useState(existing ? centsToInput(existing.totalCents) : '');
  const [price, setPrice] = useState(
    // Na edição, litros + total já determinam o preço.
    existing
      ? ''
      : last && last.fuel === fuel
        ? centsToInput(last.totalCents / last.liters)
        : centsToInput(data.settings.fallbackFuelPriceCents),
  );
  const [liters, setLiters] = useState(existing ? formatNumber(existing.liters, 2) : '');
  const [fullTank, setFullTank] = useState(existing?.fullTank ?? true);
  const [missed, setMissed] = useState(existing?.missedPrevious ?? false);
  const [at, setAt] = useState(toLocalInput(existing?.at ?? new Date().toISOString()));
  const [more, setMore] = useState(!!existing);

  const kmNum = parseDecimal(km);
  // O usuário preenche 2 dos 3 campos e o app calcula o terceiro.
  const filled = completeFuelFields({
    liters: parseDecimal(liters),
    pricePerLiterCents: parseMoneyToCents(price),
    totalCents: parseMoneyToCents(total),
  });
  const prevLog = [...data.fuelLogs].filter((f) => f.id !== id && f.at < fromLocalInput(at)).pop();
  const kmError =
    kmNum === null ? 'Informe a quilometragem.' : prevLog && kmNum < prevLog.km ? `Menor que o abastecimento anterior (${prevLog.km} km).` : null;

  async function save() {
    if (!filled || kmNum === null || kmError) return;
    const record = {
      vehicleId: data.vehicle.id!,
      at: fromLocalInput(at),
      km: Math.round(kmNum),
      fuel,
      liters: filled.liters,
      totalCents: filled.totalCents,
      fullTank,
      missedPrevious: missed,
    };
    if (existing) await db.fuelLogs.put({ ...record, id: existing.id });
    else await db.fuelLogs.add(record);
    track(existing ? 'registro_editado' : 'abastecimento_registrado', { tanque_cheio: fullTank });

    if (!existing && fullTank) {
      const segs = consumptionSegments(await db.fuelLogs.toArray());
      const lastSeg = segs[segs.length - 1];
      if (lastSeg && lastSeg.toKm === record.km) {
        toast(`Consumo deste trecho: ${formatNumber(lastSeg.kmPerLiter, 1)} km/l`);
        nav.back();
        return;
      }
    }
    toast('Abastecimento salvo');
    nav.back();
  }

  async function remove() {
    if (!existing || !confirm('Excluir este abastecimento?')) return;
    await db.fuelLogs.delete(existing.id!);
    track('registro_excluido', { tipo: 'abastecimento' });
    nav.back();
  }

  return (
    <div className="screen no-tabs">
      <TopBar title={existing ? 'Editar abastecimento' : 'Abastecimento'} />
      <Field label="Quilometragem" value={km} onChange={setKm} kind="numeric" error={kmError} />
      {data.vehicle.fuels.length > 1 && (
        <Chips value={fuel} onChange={setFuel} options={data.vehicle.fuels.map((f) => ({ value: f, label: FUEL_LABEL[f] }))} />
      )}
      <Field label="Valor total (R$)" value={total} onChange={setTotal} kind="decimal" autoFocus={!existing} placeholder="0,00" />
      <div className="grid2">
        <Field
          label="Preço por litro"
          value={price}
          onChange={setPrice}
          kind="decimal"
          placeholder={filled ? centsToInput(filled.pricePerLiterCents) : '0,00'}
        />
        <Field
          label="Litros"
          value={liters}
          onChange={setLiters}
          kind="decimal"
          placeholder={filled ? formatNumber(filled.liters, 2) : 'calculado'}
        />
      </div>
      {filled && (
        <div className="small muted">
          {formatNumber(filled.liters, 2)} L × {formatMoney(filled.pricePerLiterCents)} = {formatMoney(filled.totalCents)}
        </div>
      )}
      <Toggle label="Encheu o tanque?" checked={fullTank} onChange={setFullTank} hint="O consumo real só é calculado entre dois tanques cheios." />
      {more ? (
        <>
          <Toggle
            label="Esqueci de registrar o abastecimento anterior"
            checked={missed}
            onChange={setMissed}
            hint="Evita que o consumo deste trecho saia errado."
          />
          <label className="field">
            <span>Data e hora</span>
            <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
          </label>
        </>
      ) : (
        <button className="btn ghost" onClick={() => setMore(true)}>
          Mais opções
        </button>
      )}
      <button className="btn primary huge" disabled={!filled || !!kmError} onClick={save}>
        Salvar
      </button>
      {existing && (
        <button className="btn danger" onClick={remove}>
          Excluir
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Despesa
// ---------------------------------------------------------------------------

const CATEGORIES = Object.keys(EXPENSE_LABEL) as ExpenseCategory[];

export function ExpenseForm({ data, id }: { data: AppData; id?: number }) {
  const nav = useNav();
  const existing = id !== undefined ? data.expenses.find((x) => x.id === id) : undefined;
  const [category, setCategory] = useState<ExpenseCategory>(existing?.category ?? 'alimentacao');
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amountCents) : '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [at, setAt] = useState(toLocalInput(existing?.at ?? new Date().toISOString()));
  const cents = parseMoneyToCents(amount);

  async function save() {
    if (!cents || cents <= 0) return;
    const rec = { vehicleId: data.vehicle.id!, category, amountCents: cents, note: note.trim() || undefined, at: fromLocalInput(at) };
    if (existing) await db.expenses.put({ ...rec, id: existing.id });
    else await db.expenses.add(rec);
    track(existing ? 'registro_editado' : 'gasto_registrado', { categoria: category });
    toast('Gasto salvo');
    nav.back();
  }

  async function remove() {
    if (!existing || !confirm('Excluir este gasto?')) return;
    await db.expenses.delete(existing.id!);
    track('registro_excluido', { tipo: 'gasto' });
    nav.back();
  }

  return (
    <div className="screen no-tabs">
      <TopBar title={existing ? 'Editar gasto' : 'Gasto'} />
      <Chips value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ value: c, label: EXPENSE_LABEL[c] }))} />
      {category === 'manutencao' && (
        <div className="small muted">
          Manutenção sai da sua reserva por km e não é descontada de novo no lucro do dia. Registrar ajuda a conferir se a reserva está
          adequada.
        </div>
      )}
      <Field label="Valor (R$)" value={amount} onChange={setAmount} kind="decimal" autoFocus={!existing} />
      <Field label="Observação" value={note} onChange={setNote} placeholder="Opcional" />
      <label className="field">
        <span>Data e hora</span>
        <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
      </label>
      <button className="btn primary huge" disabled={!cents || cents <= 0} onClick={save}>
        Salvar
      </button>
      {existing && (
        <button className="btn danger" onClick={remove}>
          Excluir
        </button>
      )}
    </div>
  );
}
