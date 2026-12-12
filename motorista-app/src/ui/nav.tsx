import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'history' }
  | { name: 'calc' }
  | { name: 'more' }
  | { name: 'startShift' }
  | { name: 'endShift'; shiftId: number }
  | { name: 'editShift'; shiftId: number }
  | { name: 'daySummary'; day: string; justClosed?: boolean }
  | { name: 'fuel'; id?: number }
  | { name: 'expense'; id?: number }
  | { name: 'reports' }
  | { name: 'vehicle' }
  | { name: 'costs' }
  | { name: 'platforms' }
  | { name: 'goals' }
  | { name: 'reminders' }
  | { name: 'data' };

export const TAB_ROUTES: Route['name'][] = ['home', 'history', 'calc', 'more'];

interface Nav {
  route: Route;
  go: (r: Route) => void;
  /** Substitui a tela atual (ex.: depois de salvar um formulário). */
  replace: (r: Route) => void;
  /** Troca de aba: zera a pilha. */
  tab: (r: Route) => void;
  back: () => void;
}

const NavContext = createContext<Nav | null>(null);

/**
 * Pilha de telas sincronizada com o histórico do navegador, para o botão
 * "voltar" do Android funcionar como esperado.
 */
export function NavProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Route[]>([{ name: 'home' }]);

  useEffect(() => {
    const onPop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = useCallback((r: Route) => {
    history.pushState(null, '');
    setStack((s) => [...s, r]);
  }, []);
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), []);
  const back = useCallback(() => history.back(), []);
  const tab = useCallback((r: Route) => {
    setStack((s) => {
      // Desfaz entradas do histórico das telas empilhadas.
      if (s.length > 1) history.go(-(s.length - 1));
      return [r];
    });
  }, []);

  const value = useMemo(() => ({ route: stack[stack.length - 1], go, replace, back, tab }), [stack, go, replace, back, tab]);
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}

export function useNav(): Nav {
  const n = useContext(NavContext);
  if (!n) throw new Error('NavProvider ausente');
  return n;
}
