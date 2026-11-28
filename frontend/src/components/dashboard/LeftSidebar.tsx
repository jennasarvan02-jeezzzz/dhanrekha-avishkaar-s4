import { ChartNoAxesCombined, Files, GitFork, LayoutDashboard, List, LockKeyhole, LogOut, Plus, Shield } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, useSidebar } from '@/components/ui/sidebar';
import { useForensics } from '@/context/ForensicContext';
import { cn } from '@/lib/utils';

const steps = [
  { route: 'upload', label: 'Upload Statements', icon: Files },
  { route: 'overview', label: 'Case Overview', icon: LayoutDashboard },
  { route: 'transactions', label: 'Transactions', icon: List },
  { route: 'analytics', label: 'Statistics', icon: ChartNoAxesCombined },
  { route: 'network', label: 'Network Map', icon: GitFork },
  { route: 'freeze', label: 'Freeze & Culprit', icon: LockKeyhole },
  { route: 'verdict', label: 'Risk & Verdict', icon: Shield },
];

export function LeftSidebar({ onNewCase }: { onNewCase: () => void }) {
  const { officer, cases, activeCaseId, switchCase, logoutOfficer, loading } = useForensics();
  const { isMobile, setOpenMobile } = useSidebar();
  if (!officer) return null;

  const closeOnMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar>
      <SidebarHeader className="h-16 justify-center px-4 py-0">
        <Link to="/" onClick={closeOnMobile} className="flex items-center gap-2.5">
          <span className="brand-mark" aria-hidden="true">
            <img src="/logo.png" alt="" />
          </span>
          <span className="bg-gradient-to-b from-white to-zinc-400 bg-clip-text text-sm font-extrabold tracking-[0.06em] text-transparent">
            DHANREKHA
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <div className="grid gap-2">
          <label
            htmlFor="active-case"
            className="px-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-400"
          >
            Active Case
          </label>
          <select
            id="active-case"
            className="h-9 w-full rounded-md border border-zinc-100/18 bg-black/25 px-2.5 font-mono text-xs text-zinc-100 outline-none transition-colors hover:border-zinc-100/28 focus:border-zinc-300"
            value={activeCaseId ?? ''}
            disabled={!cases.length}
            onChange={event => switchCase(event.target.value)}
          >
            {!cases.some(item => item.caseId === activeCaseId) && (
              <option value="">{loading ? 'Loading cases...' : 'Select a case'}</option>
            )}
            {cases.map(item => (
              <option key={item.caseId} value={item.caseId}>
                {item.caseId}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              closeOnMobile();
              onNewCase();
            }}
            className="w-full justify-start border-zinc-100/18 bg-white/[0.045] text-zinc-200 hover:border-zinc-100/28 hover:bg-white/[0.08]"
          >
            <Plus className="size-3.5 text-zinc-300" />
            New Case
          </Button>
        </div>

        <Separator className="my-1" />

        <nav aria-label="Investigation workflow" className="grid gap-1">
          <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-zinc-500">
            Investigation
          </p>
          {steps.map(({ route, label, icon: Icon }) => (
            <NavLink
              key={route}
              to={'/dashboard/' + route}
              onClick={closeOnMobile}
              className={({ isActive }) =>
                cn(
                  'flex h-9 items-center gap-2.5 rounded-md border px-2.5 text-[13px] font-medium transition-colors',
                  isActive
                    ? 'border-zinc-100/18 bg-white/[0.08] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.20)]'
                    : 'border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200',
                )
              }
            >
              <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>
      </SidebarContent>

      <SidebarFooter>
        <div className="px-1">
          <p className="truncate text-xs font-semibold text-zinc-100">{officer.name}</p>
          <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-400">{officer.badgeId}</p>
        </div>
        <p className="px-1 text-[10px] uppercase tracking-[0.07em] text-zinc-500">
          Offline Engine · 0 Cloud Uploads
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void logoutOfficer()}
          className="w-full justify-start px-2 text-zinc-400 hover:bg-[#1D151D] hover:text-[#FCA5A5]"
        >
          <LogOut className="size-4" strokeWidth={1.75} />
          Logout
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}
