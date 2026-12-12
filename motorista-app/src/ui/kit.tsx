import { useEffect, useState, type ReactNode } from 'react';
import { useNav } from './nav';

export function TopBar({ title, back = true, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const nav = useNav();
  return (
    <div className="topbar">
      {back && (
        <button className="icon-btn" aria-label="Voltar" onClick={nav.back}>
          ←
        </button>
      )}
      <h1>{title}</h1>
      {right}
    </div>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: ReactNode;
  error?: string | null;
  placeholder?: string;
  /** decimal = teclado numérico com vírgula; numeric = só inteiros. */
  kind?: 'decimal' | 'numeric' | 'text';
  autoFocus?: boolean;
  prefix?: string;
}

export function Field({ label, value, onChange, hint, error, placeholder, kind = 'text', autoFocus }: FieldProps) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode={kind === 'text' ? 'text' : kind}
        autoFocus={autoFocus}
        enterKeyHint="next"
      />
      {error ? <small className="error">{error}</small> : hint ? <small className="hint">{hint}</small> : null}
    </label>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="toggle">
      <div>
        <div>{label}</div>
        {hint && <div className="small muted">{hint}</div>}
      </div>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="chips">
      {options.map((o) => (
        <button key={o.value} type="button" className={`chip ${o.value === value ? 'on' : ''}`} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, className = '' }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className={`value ${className}`}>{value}</div>
    </div>
  );
}

export function Progress({ value, state = '' }: { value: number; state?: string }) {
  return (
    <div className={`progress ${state}`}>
      <div style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} />
    </div>
  );
}

export function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

let toastListener: ((msg: string) => void) | null = null;
export function toast(msg: string) {
  toastListener?.(msg);
}
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    toastListener = (m) => setMsg(m);
    return () => {
      toastListener = null;
    };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 2200);
    return () => clearTimeout(t);
  }, [msg]);
  return msg ? <div className="toast">{msg}</div> : null;
}

export function signClass(n: number): string {
  return n > 0 ? 'pos' : n < 0 ? 'neg' : '';
}
