import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChartNoAxesCombined,
  ChevronRight,
  CircleHelp,
  LayoutDashboard,
  LockKeyhole,
  MoreHorizontal,
  NotebookPen,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AddFoodButton } from '@/components/add-food';
import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { usePreferences } from './preferences-context';

export const navigation = [
  { path: '/', label: 'Today', icon: LayoutDashboard },
  { path: '/diary', label: 'Diary', icon: NotebookPen },
  { path: '/search', label: 'Food Search', icon: Search },
  { path: '/insights', label: 'Insights', icon: ChartNoAxesCombined },
  { path: '/coach', label: 'Coach', icon: Sparkles },
  { path: '/recipes', label: 'Recipes', icon: BookOpen },
  { path: '/settings', label: 'Settings', icon: Settings2 },
];

function PrivacyDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          className="privacy-button"
          aria-label="On this device: local privacy details"
        >
          <ShieldCheck size={15} aria-hidden="true" />
          <span>On this device</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <span className="feature-icon">
          <LockKeyhole size={24} aria-hidden="true" />
        </span>
        <DialogTitle>Your space stays yours.</DialogTitle>
        <DialogDescription>
          No accounts, tracking, or cloud sync. Your optional preferences are
          saved in this browser, on this computer. Core features send no data to
          external services. Optional Grok explanations send only the context
          you select, preview and explicitly approve; API charges may apply.
          Keys stay in a private server file.
        </DialogDescription>
        <p className="field-hint">
          Keep the localhost server running when internet is disconnected.
          Browser clearing, private mode, and storage eviction can erase your
          diary and custom foods. Keep original labels and save a JSON backup
          from Settings → Backup & recovery.
        </p>
        <DialogClose asChild>
          <Button>Got it</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

function MoreNavigation() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" className="mobile-nav-item">
          <MoreHorizontal size={21} aria-hidden="true" />
          <span>More</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="more-dialog">
        <DialogTitle>Your NutriLens space</DialogTitle>
        <DialogDescription>
          Explore your tools and preferences.
        </DialogDescription>
        <nav aria-label="More navigation">
          {navigation.slice(3).map(({ path, label, icon: Icon }) => (
            <DialogClose key={path} asChild>
              <NavLink to={path} className="more-link">
                <Icon size={20} aria-hidden="true" />
                <span>{label}</span>
                <ChevronRight size={16} aria-hidden="true" />
              </NavLink>
            </DialogClose>
          ))}
        </nav>
      </DialogContent>
    </Dialog>
  );
}

export function Shell() {
  const location = useLocation();
  const previousPath = useRef(location.pathname);
  const { issue } = usePreferences();
  const [online, setOnline] = useState(() => navigator.onLine);
  const current =
    navigation.find((item) => item.path === location.pathname)?.label ??
    (location.pathname === '/welcome'
      ? 'Welcome'
      : location.pathname === '/recovery'
        ? 'Backup & recovery'
        : 'Page not found');
  useEffect(() => {
    document.title = `${current} · NutriLens`;
    if (previousPath.current === location.pathname) return;
    previousPath.current = location.pathname;
    const frame = requestAnimationFrame(() =>
      document.getElementById('main-content')?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [location.pathname, current]);
  useEffect(() => {
    const handleOnline = () => setOnline(true),
      handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link to="/" aria-label="NutriLens home" className="brand-link">
          <Brand />
        </Link>
        <p className="sidebar-tagline">A little more balance.</p>
        <div className="nav-label">YOUR EVERYDAY</div>
        <nav aria-label="Primary navigation">
          {navigation.map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/'}
              className={({ isActive }) =>
                `sidebar-link${isActive ? ' active' : ''}`
              }
            >
              <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
              <span>{label}</span>
              {label === 'Today' && <span className="nav-dot" />}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-card">
            <span className="local-icon">
              <LockKeyhole size={18} aria-hidden="true" />
            </span>
            <strong>A space of your own.</strong>
            <p>Local. Private. At your pace.</p>
            <Button variant="ghost" size="small" asChild>
              <Link to="/settings">
                Your preferences <ChevronRight size={14} aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <span className="sidebar-footer">
            Made for your everyday <span aria-hidden="true">✧</span>
          </span>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="desktop-breadcrumb">
            <span>My workspace</span>
            <ChevronRight size={14} aria-hidden="true" />
            <strong>{current}</strong>
          </div>
          <Link to="/" className="mobile-brand" aria-label="NutriLens home">
            <Brand />
          </Link>
          <div className="topbar-actions">
            <PrivacyDialog />
            <Button variant="ghost" size="icon" asChild>
              <Link to="/settings" aria-label="Open settings">
                <Settings2 size={19} aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </header>
        {!online && (
          <div className="connection-notice" role="status">
            <WifiOff size={16} aria-hidden="true" />
            <span>
              Internet unavailable. Local pages and preferences still work while
              this server is running.
            </span>
          </div>
        )}
        {issue && (
          <div className="storage-notice" role="alert">
            <CircleHelp size={18} aria-hidden="true" />
            <span>
              {issue} <Link to="/settings">Open Settings</Link>
            </span>
          </div>
        )}
        <main id="main-content" tabIndex={-1} aria-label={current}>
          <Outlet />
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        <NavLink to="/" end className="mobile-nav-item">
          <LayoutDashboard size={21} aria-hidden="true" />
          <span>Today</span>
        </NavLink>
        <NavLink to="/diary" className="mobile-nav-item">
          <NotebookPen size={21} aria-hidden="true" />
          <span>Diary</span>
        </NavLink>
        <AddFoodButton mobile />
        <NavLink to="/search" className="mobile-nav-item">
          <Search size={21} aria-hidden="true" />
          <span>Search</span>
        </NavLink>
        <MoreNavigation />
      </nav>
    </div>
  );
}
