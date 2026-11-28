import { Suspense, useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import CursorFlowCanvas from '@/components/CursorFlowCanvas';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useForensics } from '@/context/ForensicContext';
import { ConnectionBanner } from '@/components/ui/ConnectionBanner';
import { Pending, RequestError } from '@/components/ui/WorkspaceUI';
import { LeftSidebar } from './LeftSidebar';
import { NewCaseModal } from './NewCaseModal';

type DashboardContext = { openNewCase: () => void };

export const useDashboard = () => useOutletContext<DashboardContext>();

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard/upload': 'Statement Ingestion',
  '/dashboard/overview': 'Case Overview',
  '/dashboard/transactions': 'Transaction Ledger',
  '/dashboard/analytics': 'Forensic Statistics',
  '/dashboard/network': 'Network Map',
  '/dashboard/freeze': 'Freeze & Culprit',
  '/dashboard/verdict': 'Risk & Verdict',
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'IO';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function DashboardLayout() {
  const { officer, activeCaseId, connection, error, refreshCases } = useForensics();
  const [newCaseOpen, setNewCaseOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);

  if (!officer) return <Navigate to="/login" replace />;

  const pageTitle = ROUTE_TITLES[pathname] ?? 'Investigation Workspace';

  return (
    <TooltipProvider delayDuration={180}>
      <SidebarProvider>
        <CursorFlowCanvas className="fixed inset-0 z-0 pointer-events-none opacity-50" />
        <LeftSidebar onNewCase={() => setNewCaseOpen(true)} />
        <SidebarInset className="relative bg-transparent">
          <header className="glass-surface sticky top-0 z-20 flex h-16 shrink-0 items-center gap-3 border-b px-4 sm:px-6">
            <SidebarTrigger aria-label="Toggle navigation" />
            <div className="flex min-w-0 items-center gap-3">
              <h1 className="truncate text-sm font-semibold tracking-[-0.015em] text-zinc-100 sm:text-base">
                {pageTitle}
              </h1>
              {activeCaseId && (
                <Badge variant="secondary" className="hidden font-mono text-[11px] sm:inline-flex">
                  {activeCaseId}
                </Badge>
              )}
            </div>

            <div className="ml-auto flex items-center gap-3">
              <div
                role="status"
                className="flex items-center gap-2 rounded-md border border-zinc-100/18 bg-white/[0.045] px-2.5 py-1 text-[11px] font-medium text-zinc-300"
              >
                <span
                  aria-hidden="true"
                  className={
                    connection === 'online'
                      ? 'size-1.5 rounded-full bg-emerald-400'
                      : connection === 'checking'
                        ? 'size-1.5 rounded-full bg-zinc-400'
                        : 'size-1.5 rounded-full bg-[#F32E35]'
                  }
                />
                <span className="hidden sm:inline">
                  {connection === 'online'
                    ? 'Local Engine Online'
                    : connection === 'checking'
                      ? 'Connecting...'
                      : 'Engine Offline'}
                </span>
              </div>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Avatar className="size-8 cursor-default border-zinc-200/20 bg-[#171620]">
                    <AvatarFallback className="bg-gradient-to-b from-zinc-700/80 to-zinc-900 text-[11px] font-semibold tracking-wider text-zinc-100">
                      {initials(officer.name)}
                    </AvatarFallback>
                  </Avatar>
                </TooltipTrigger>
                <TooltipContent align="end" className="grid gap-0.5">
                  <span className="font-semibold text-zinc-100">{officer.name}</span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {officer.badgeId} · {officer.station}
                  </span>
                </TooltipContent>
              </Tooltip>
            </div>
          </header>

          <main className="flex min-w-0 flex-1 flex-col gap-6 bg-transparent p-4 sm:p-6 lg:px-8" id="workspace-main" tabIndex={-1}>
            <ConnectionBanner />
            {error && connection !== 'offline' && (
              <RequestError message={error} retry={() => void refreshCases()} />
            )}
            <Suspense fallback={<Pending />}>
              <Outlet context={{ openNewCase: () => setNewCaseOpen(true) } satisfies DashboardContext} />
            </Suspense>
          </main>
        </SidebarInset>

        {newCaseOpen && (
          <NewCaseModal
            onClose={() => setNewCaseOpen(false)}
            onCreated={() => {
              setNewCaseOpen(false);
              navigate('/dashboard/upload');
            }}
          />
        )}
      </SidebarProvider>
    </TooltipProvider>
  );
}
