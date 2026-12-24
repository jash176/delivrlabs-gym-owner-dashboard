import { Bell, ChevronsLeft, ChevronsRight, Lock, LogOut, Menu, Search, Settings, WifiOff, X, ArrowLeftRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useMatches, useNavigate } from 'react-router';

import { useConfigState, useGym } from '@/app/config-context';
import { Avatar, Monogram } from '@/components/ui/avatar';
import { Button, IconButton } from '@/components/ui/button';
import { CommandPalette } from '@/components/ui/command-palette';
import { NAV_ITEMS, SETTINGS_ITEM, type NavItem } from '@/features/nav';
import { useFeature, useFeatureAccess } from '@/features/use-feature';
import { useOwnerProfile } from '@/hooks/use-data';
import { useAuth } from '@/app/auth-context';
import { useGymSwitcher } from '@/app/workspaces';
import { useModKey } from '@/hooks/use-hotkey';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useStoredState } from '@/hooks/use-stored-state';

import styles from './app-shell.module.css';

/** Route `handle`: a static title, or a component that renders the top-bar heading. */
export type RouteHandle = { title: string; Heading?: () => ReactNode };

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export function AppShell() {
  const roomy = useMediaQuery('(min-width: 1024px)');
  const mobile = useMediaQuery('(max-width: 767px)');
  const [pref, setPref] = useStoredState<boolean | null>('gym-admin:sidebar-collapsed', null);
  // On phones the sidebar is an off-canvas drawer, always shown at full width.
  const collapsed = mobile ? false : (pref ?? !roomy);
  const [paletteOpen, setPaletteOpen] = useState(false);
  useModKey('k', () => setPaletteOpen((o) => !o));
  const { pathname } = useLocation();
  // The drawer remembers the path it was opened on, so navigating (or growing past phone width) closes it.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = mobile && drawerPath === pathname;
  const setDrawerOpen = (open: boolean) => setDrawerPath(open ? pathname : null);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerPath(null);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  // Lets fixed overlays outside the shell (the demo button) clear the sidebar.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--sidebar-current', mobile ? '0px' : `var(${collapsed ? '--sidebar-collapsed' : '--sidebar-width'})`);
    return () => {
      root.style.removeProperty('--sidebar-current');
    };
  }, [collapsed, mobile]);

  return (
    <>
      <a href="#main" className="skipLink printHide">
        Skip to content
      </a>
      <div data-shell className={[styles.shell, collapsed && styles.collapsed, mobile && styles.mobile, drawerOpen && styles.drawerOpen].filter(Boolean).join(' ')}>
        {mobile ? <div className={styles.scrim} aria-hidden onClick={() => setDrawerOpen(false)} /> : null}
        <Sidebar
          id="app-sidebar"
          collapsed={collapsed}
          onToggle={() => setPref(!collapsed)}
          drawer={mobile}
          hidden={mobile && !drawerOpen}
          onClose={() => setDrawerOpen(false)}
        />
        <div className={styles.column}>
          <TopBar onSearch={() => setPaletteOpen(true)} onMenu={mobile ? () => setDrawerOpen(true) : undefined} menuOpen={drawerOpen} />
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

function Sidebar({
  id,
  collapsed,
  onToggle,
  drawer,
  hidden,
  onClose,
}: {
  id: string;
  collapsed: boolean;
  onToggle: () => void;
  drawer: boolean;
  hidden: boolean;
  onClose: () => void;
}) {
  const gym = useGym();
  const access = useFeatureAccess();
  const items = NAV_ITEMS.filter((n) => !access(n.feature).hidden);
  const isOwner = useAuth().role !== 'front_desk';
  const ref = useRef<HTMLElement>(null);

  // Move focus into the drawer when it opens.
  useEffect(() => {
    if (!drawer || hidden) return;
    const el = ref.current;
    (el?.querySelector<HTMLElement>('[aria-current="page"]') ?? el?.querySelector<HTMLElement>('a'))?.focus();
  }, [drawer, hidden]);

  return (
    <aside
      id={id}
      ref={ref}
      className={`${styles.sidebar} printHide`}
      aria-label="Sidebar"
      inert={hidden}
      role={drawer ? 'dialog' : undefined}
      aria-modal={drawer && !hidden ? true : undefined}>
      <div className={styles.brand}>
        <Monogram text={gym.logo.monogram} size="md" />
        <div className={styles.brandText}>
          <span className={styles.brandName}>{gym.shortName}</span>
          <span className="labelSm muted">Admin</span>
        </div>
        {drawer ? (
          <span className={styles.drawerClose}>
            <IconButton icon={X} label="Close menu" onClick={onClose} />
          </span>
        ) : null}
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
        {isOwner ? <SideLink item={SETTINGS_ITEM} collapsed={collapsed} locked={false} /> : null}
        {drawer ? null : (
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
        )}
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

function TopBar({ onSearch, onMenu, menuOpen }: { onSearch: () => void; onMenu?: () => void; menuOpen: boolean }) {
  const matches = useMatches();
  const handle = [...matches].reverse().find((m) => (m.handle as RouteHandle | undefined)?.title)?.handle as RouteHandle | undefined;
  const reminders = useFeature('owner_reminders');
  const navigate = useNavigate();

  return (
    <header className={`${styles.topbar} printHide`}>
      {onMenu ? (
        <button type="button" className={styles.menuBtn} onClick={onMenu} aria-label="Open menu" aria-controls="app-sidebar" aria-expanded={menuOpen}>
          <Menu size={22} aria-hidden />
        </button>
      ) : null}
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

const ROLE_LABEL = { owner: 'Owner', front_desk: 'Front desk' } as const;

function OwnerMenu() {
  const owner = useOwnerProfile();
  const gym = useGym();
  const auth = useAuth();
  const switcher = useGymSwitcher();
  const roleLabel = auth.role ? ROLE_LABEL[auth.role] : auth.isPlatformAdmin ? 'Platform admin (view only)' : '';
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
              {roleLabel} · {gym.name}
            </p>
          </div>
          {auth.role !== 'front_desk' ? (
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
          ) : null}
          {switcher && (switcher.workspaces.length > 1 || auth.isPlatformAdmin) ? (
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                setOpen(false);
                switcher.switchGym();
              }}>
              <ArrowLeftRight size={16} aria-hidden /> Switch gym
            </button>
          ) : null}
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            onClick={() => {
              setOpen(false);
              // On the shared address the sign-in lives outside this gym's app: reload into it.
              void auth.signOut().then(() => (switcher ? window.location.assign('/login') : navigate('/login', { replace: true })));
            }}>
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
