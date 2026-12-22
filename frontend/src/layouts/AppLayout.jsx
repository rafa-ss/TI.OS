import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Sidebar from './Sidebar';
import OfflineSync from '../components/OfflineSync';

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  return (
    <div className="app-shell flex min-h-screen bg-[var(--app-bg)]">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <main className="app-page flex-1 min-w-0 px-4 py-6 pb-24 sm:px-6 sm:py-8 sm:pb-24 xl:px-9 xl:py-9">
          <div className="mx-auto w-full max-w-[1600px]">
            <button type="button" onClick={() => setOpen(true)} aria-label="Abrir menu lateral" className="app-mobile-menu mb-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-[var(--app-surface)] px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:text-slate-200 lg:hidden">
              <Menu size={18} /> Menu
            </button>
            <Outlet />
          </div>
        </main>
      </div>
      <OfflineSync />
    </div>
  );
}
