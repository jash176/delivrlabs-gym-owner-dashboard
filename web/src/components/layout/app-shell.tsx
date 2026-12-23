import { Bell, ChevronsLeft, ChevronsRight, Lock, LogOut, Search, Settings, WifiOff } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useMatches, useNavigate } from 'react-router';

import { useConfigState, useGym } from '@/app/config-context';
import { Avatar, Monogram } from '@/components/ui/avatar';
import { Button, IconButton } from '@/components/ui/button';
import { CommandPalette } from '@/components/ui/command-palette';
import { NAV_ITEMS, SETTINGS_ITEM, type NavItem } from '@/features/nav';
import { useFeature, useFeatureAccess } from '@/features/use-feature';
import { useOwnerProfile } from '@/hooks/use-data';
import { useModKey } from '@/hooks/use-hotkey';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useStoredState } from '@/hooks/use-stored-state';

import styles from './app-shell.module.css';

/** Route `handle`: a static title, or a component that renders the top-bar heading. */
export type RouteHandle = { title: string; Heading?: () => ReactNode };

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export function AppShell() {
  const roomy = useMediaQuery('(min-width: 1024px)');
  const [pref, setPref] = useStoredState<boolean | null>('gym-admin:sidebar-collapsed', null);
  const collapsed = pref ?? !roomy;
  const [paletteOpen, setPaletteOpen] = useState(false);
  useModKey('k', () => setPaletteOpen((o) => !o));

  // Lets fixed overlays outside the shell (the demo button) clear the sidebar.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--sidebar-current', `var(${collapsed ? '--sidebar-collapsed' : '--sidebar-width'})`);
    return () => {
      root.style.removeProperty('--sidebar-current');
    };
  }, [collapsed]);

  return (
    <>
      <a href="#main" className="skipLink printHide">
        Skip to content
      </a>
      <div data-shell className={[styles.shell, collapsed && styles.collapsed].filter(Boolean).join(' ')}>
        <Sidebar collapsed={collapsed} onToggle={() => setPref(!collapsed)} />
        <div className={styles.column}>
          <TopBar onSearch={() => setPaletteOpen(true)} />
          <OfflineBanner />
          <main id="main" className={styles.main} tabIndex={-1}>
            <div className={styles.content}>
              <Outlet />
            </div>
          </main>
        </div>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const gym = useGym();
  const access = useFeatureAccess();
  const items = NAV_ITEMS.filter((n) => !access(n.feature).hidden);

  return (
    <aside className={`${styles.sidebar} printHide`} aria-label="Sidebar">
      <div className={styles.brand}>
        <Monogram text={gym.logo.monogram} size="md" />
        <div className={styles.brandText}>
          <span className={styles.brandName}>{gym.shortName}</span>
          <span className="labelSm muted">Admin</span>
        </div>
      </div>
      <nav aria-label="Main" className={styles.navScroll}>
        <ul className={styles.navList}>
          {items.map((n) => (
            <li key={n.to}>
              <SideLink item={n} collapsed={collapsed} locked={access(n.feature).locked} />
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.sideFoot}>
        <SideLink item={SETTINGS_ITEM} collapsed={collapsed} locked={false} />
        <button
          type="button"
          className={`${styles.navLink} ${styles.collapseBtn}`}
          onClick={onToggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : undefined}>
          {collapsed ? <ChevronsRight size={18} aria-hidden /> : <ChevronsLeft size={18} aria-hidden />}
          <span className={styles.navLabel}>Collapse</span>
        </button>
      </div>
    </aside>
  );
}

function SideLink({ item, collapsed, locked }: { item: NavItem; collapsed: boolean; locked: boolean }) {
  const name = locked ? `${item.label} (Pro)` : item.label;
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={styles.navLink}
      aria-label={collapsed || locked ? name : undefined}
      title={collapsed ? name : undefined}>
      <item.icon size={18} aria-hidden strokeWidth={2} />
      <span className={styles.navLabel}>{item.label}</span>
      {locked ? (
        <>
          <Lock size={13} className={styles.navLock} aria-hidden />
          <Lock size={10} className={styles.lockDot} aria-hidden />
        </>
      ) : null}
    </NavLink>
  );
}

function TopBar({ onSearch }: { onSearch: () => void }) {
  const matches = useMatches();
  const handle = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title)?.handle as RouteHandle | undefined;
  const reminders = useFeature('owner_reminders');
  const navigate = useNavigate();

  return (
    <header className={`${styles.topbar} printHide`}>
      <div className={styles.titleBlock}>
        {handle?.Heading ? <handle.Heading /> : <h1 className={styles.pageTitle}>{handle?.title ?? 'Admin'}</h1>}
      </div>
      <button type="button" className={styles.searchTrigger} onClick={onSearch} aria-label="Search members (⌘K)" aria-keyshortcuts="Meta+K Control+K">
        <Search size={16} aria-hidden />
        <span className={styles.searchText}>Search members…</span>
        <kbd className={styles.kbd} aria-hidden>
          {isMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>
      <div className={styles.topActions}>
        {reminders.enabled ? <IconButton icon={Bell} label="Reminders" onClick={() => navigate('/reminders')} /> : null}
        <OwnerMenu />
      </div>
    </header>
  );
}

/** Exported so the dashboard route can show a greeting in the top bar. */
export function TopBarHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <>
      <h1 className={styles.pageTitle}>{title}</h1>
      {subtitle ? <p className={styles.pageSub}>{subtitle}</p> : null}
    </>
  );
}

function OwnerMenu() {
  const owner = useOwnerProfile();
  const gym = useGym();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    wrap.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    const items = [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      setOpen(false);
      wrap.current?.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(i + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(i - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div className={styles.menuWrap} ref={wrap}>
      <button
        type="button"
        className={styles.avatarBtn}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account: ${owner.name}`}
        onClick={() => setOpen((o) => !o)}>
        <Avatar name={owner.name} />
      </button>
      {open ? (
        <div className={styles.menu} role="menu" aria-label="Account" onKeyDown={onMenuKey}>
          <div className={styles.menuHead}>
            <p className="label">{owner.name}</p>
            <p className="labelSm muted" style={{ fontWeight: 500 }}>
              Owner · {gym.name}
            </p>
          </div>
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            onClick={() => {
              setOpen(false);
              navigate('/settings');
            }}>
            <Settings size={16} aria-hidden /> Gym settings
          </button>
          {/* TODO: wire to auth once it exists. */}
          <button type="button" role="menuitem" className={styles.menuItem} onClick={() => setOpen(false)}>
            <LogOut size={16} aria-hidden /> Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

function OfflineBanner() {
  const { offline, retry } = useConfigState();
  if (!offline) return null;
  return (
    <div className={styles.offline} role="status">
      <WifiOff size={16} aria-hidden />
      {offline === 'cache' ? 'Offline — showing your last saved gym settings.' : 'Offline — running with basic settings. Some features are unavailable.'}
      <Button size="sm" onClick={retry}>
        Reconnect
      </Button>
    </div>
  );
}
