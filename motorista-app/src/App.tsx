import { useEffect, useState } from 'react';
import { track } from './data/events';
import { useAppData, type AppData } from './data/hooks';
import { Calculator } from './screens/Calculator';
import { DaySummary } from './screens/DaySummary';
import { ExpenseForm, FuelForm } from './screens/Forms';
import { History } from './screens/History';
import { Home } from './screens/Home';
import { Onboarding } from './screens/Onboarding';
import { ShiftForm, StartShift } from './screens/ShiftScreens';
import {
  CostsSettings,
  DataScreen,
  GoalsSettings,
  More,
  PlatformsSettings,
  RemindersScreen,
  Reports,
  VehicleSettings,
} from './screens/Settings';
import { Sheet, ToastHost } from './ui/kit';
import { NavProvider, TAB_ROUTES, useNav, type Route } from './ui/nav';

export function App() {
  const data = useAppData();

  useEffect(() => {
    track('app_aberto');
    // Pede ao navegador para não apagar os dados locais por falta de espaço.
    void navigator.storage?.persist?.();
  }, []);

  if (data === undefined) return null; // carregando
  return (
    <div className="app">
      {data === null ? (
        <Onboarding />
      ) : (
        <NavProvider>
          <Shell data={data} />
        </NavProvider>
      )}
      <ToastHost />
    </div>
  );
}

function Shell({ data }: { data: AppData }) {
  const { route } = useNav();
  const showTabs = TAB_ROUTES.includes(route.name);
  return (
    <>
      <Screen route={route} data={data} />
      {showTabs && <TabBar data={data} />}
    </>
  );
}

function Screen({ route, data }: { route: Route; data: AppData }) {
  switch (route.name) {
    case 'home':
      return <Home data={data} />;
    case 'history':
      return <History data={data} />;
    case 'calc':
      return <Calculator data={data} />;
    case 'more':
      return <More data={data} />;
    case 'startShift':
      return <StartShift data={data} />;
    case 'endShift':
      return <ShiftForm key={route.shiftId} data={data} shiftId={route.shiftId} mode="end" />;
    case 'editShift':
      return <ShiftForm key={route.shiftId} data={data} shiftId={route.shiftId} mode="edit" />;
    case 'daySummary':
      return <DaySummary data={data} day={route.day} justClosed={route.justClosed} />;
    case 'fuel':
      return <FuelForm data={data} id={route.id} />;
    case 'expense':
      return <ExpenseForm data={data} id={route.id} />;
    case 'reports':
      return <Reports data={data} />;
    case 'vehicle':
      return <VehicleSettings data={data} />;
    case 'costs':
      return <CostsSettings data={data} />;
    case 'platforms':
      return <PlatformsSettings data={data} />;
    case 'goals':
      return <GoalsSettings data={data} />;
    case 'reminders':
      return <RemindersScreen data={data} />;
    case 'data':
      return <DataScreen />;
  }
}

function TabBar({ data }: { data: AppData }) {
  const nav = useNav();
  const [sheet, setSheet] = useState(false);
  const tabs: { route: Route; icon: string; label: string }[] = [
    { route: { name: 'home' }, icon: '🏠', label: 'Início' },
    { route: { name: 'history' }, icon: '📋', label: 'Histórico' },
  ];
  const tabs2: { route: Route; icon: string; label: string }[] = [
    { route: { name: 'calc' }, icon: '🧮', label: 'Vale a pena?' },
    { route: { name: 'more' }, icon: '☰', label: 'Mais' },
  ];
  const btn = (t: (typeof tabs)[number]) => (
    <button key={t.label} className={`tab ${nav.route.name === t.route.name ? 'on' : ''}`} onClick={() => nav.tab(t.route)}>
      <span className="t-ico">{t.icon}</span>
      {t.label}
    </button>
  );
  const open = (r: Route) => {
    setSheet(false);
    nav.go(r);
  };

  return (
    <>
      <nav className="tabs">
        <div className="tabs-inner">
          {tabs.map(btn)}
          <button className="tab plus" aria-label="Registrar" onClick={() => setSheet(true)}>
            <span className="t-ico">+</span>
            Registrar
          </button>
          {tabs2.map(btn)}
        </div>
      </nav>
      {sheet && (
        <Sheet onClose={() => setSheet(false)}>
          {data.openShift ? (
            <button className="item" onClick={() => open({ name: 'endShift', shiftId: data.openShift!.id! })}>
              <span className="ico">🏁</span>
              <span className="main title">Encerrar turno</span>
            </button>
          ) : (
            <button className="item" onClick={() => open({ name: 'startShift' })}>
              <span className="ico">▶️</span>
              <span className="main title">Iniciar turno</span>
            </button>
          )}
          <button className="item" onClick={() => open({ name: 'fuel' })}>
            <span className="ico">⛽</span>
            <span className="main title">Abastecimento</span>
          </button>
          <button className="item" onClick={() => open({ name: 'expense' })}>
            <span className="ico">🧾</span>
            <span className="main title">Gasto</span>
          </button>
          <button className="item" onClick={() => open({ name: 'reminders' })}>
            <span className="ico">🔧</span>
            <span className="main title">Manutenção feita</span>
          </button>
        </Sheet>
      )}
    </>
  );
}
