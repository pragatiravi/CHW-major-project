import { useState, useEffect } from 'react';
import { 
  Heart, 
  Wifi, 
  WifiOff, 
  RefreshCw, 
  Bell, 
  Sun, 
  Moon, 
  LogOut,
  Users, 
  BrainCircuit, 
  BookOpen, 
  Pill, 
  Hospital, 
  Clock, 
  Activity, 
  Settings, 
  FileText, 
  ShieldCheck, 
  Camera, 
  Bot, 
  Home,
  Stethoscope, 
  FlaskConical, 
  Database,
  Search,
  Menu,
  X,
  Download,
  AlertCircle,
  MoreHorizontal,
  Sparkles
} from 'lucide-react';
import { useLanguage } from '../shared/LanguageContext';
import LanguageSwitcher from '../shared/LanguageSwitcher';
import { subscribeSyncStatus, executeSync } from '../../lib/sync/syncEngine';
import { subscribeToInstallPrompt, promptPWAInstall } from '../../registerServiceWorker';
import { isSupabaseConfigured } from '../../lib/supabaseClient';
import { resetDemoData } from '../../lib/db/dexieDb';

export default function AppShell({
  children,
  currentUser,
  userRole,
  onLogout,
  isOffline,
  toggleOffline,
  offlineQueueCount,
  onSyncNow,
  theme,
  toggleTheme,
  unreadNotifications,
  onOpenNotifications,
  activeNav,
  setActiveNav,
  globalSearch,
  setGlobalSearch,
  onOpenAiCopilot
}) {
  const { t } = useLanguage();
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [canInstallPWA, setCanInstallPWA] = useState(false);
  const [syncState, setSyncState] = useState({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    status: 'synced',
    pendingCount: offlineQueueCount || 0,
    conflictsCount: 0,
    lastSyncedAt: null,
    lastError: null
  });

  useEffect(() => {
    const unsubSync = subscribeSyncStatus((state) => {
      setSyncState(state);
    });
    const unsubInstall = subscribeToInstallPrompt((canInstall) => {
      setCanInstallPWA(canInstall);
    });
    return () => {
      unsubSync();
      unsubInstall();
    };
  }, []);

  const handleManualSync = async () => {
    if (onSyncNow) {
      await onSyncNow();
    } else {
      await executeSync(currentUser);
    }
  };

  const handleInstallClick = async () => {
    const installed = await promptPWAInstall();
    if (installed) {
      setCanInstallPWA(false);
    }
  };

  const roleMeta = {
    chw: {
      title: t('roleCHW'),
      badge: t('roleBadgeChw'),
      icon: Users,
      color: 'text-sky-600',
      bgColor: 'bg-sky-50'
    },
    doctor: {
      title: t('roleDoctor'),
      badge: t('roleBadgeDoctor'),
      icon: Stethoscope,
      color: 'text-indigo-600',
      bgColor: 'bg-indigo-50'
    },
    patient: {
      title: t('rolePatient'),
      badge: t('roleBadgePatient'),
      icon: Heart,
      color: 'text-emerald-600',
      bgColor: 'bg-emerald-50'
    },
    supervisor: {
      title: t('roleSupervisor'),
      badge: t('roleBadgeSupervisor'),
      icon: Activity,
      color: 'text-amber-600',
      bgColor: 'bg-amber-50'
    },
    admin: {
      title: t('roleAdmin'),
      badge: t('roleBadgeAdmin'),
      icon: Settings,
      color: 'text-purple-600',
      bgColor: 'bg-purple-50'
    }
  };

  const navConfigs = {
    chw: [
      { id: 'home', label: t('navDashboard'), icon: Home },
      { id: 'patients', label: t('navPatients'), icon: Users },
      { id: 'screening', label: t('navScreening'), icon: BrainCircuit, badge: t('navBadge7Step') },
      { id: 'counselling', label: t('navCounselling'), icon: BookOpen },
      { id: 'referrals', label: t('navReferrals'), icon: Hospital },
      { id: 'medications', label: t('navMedications'), icon: Pill },
      { id: 'followups', label: t('navFollowups'), icon: Clock },
      { id: 'offline', label: t('navOfflineSync'), icon: WifiOff, count: offlineQueueCount }
    ],
    doctor: [
      { id: 'triage', label: t('navTriage'), icon: Hospital, badge: t('navBadgePriority') },
      { id: 'patients', label: t('navDoctorRecords'), icon: Users },
      { id: 'prescriptions', label: t('navPrescriptions'), icon: Pill }
    ],
    patient: [
      { id: 'overview', label: t('navHealthOverview'), icon: Home },
      { id: 'medicines', label: t('navDailyMeds'), icon: Pill },
      { id: 'chatbot', label: t('navAssistant'), icon: Bot, badge: t('navBadgeGuide') },
      { id: 'ocr', label: t('navPrescriptionScanner'), icon: Camera },
      { id: 'family', label: t('navFamily'), icon: Users },
      { id: 'appointments', label: t('navAppointments'), icon: Hospital }
    ],
    supervisor: [
      { id: 'overview', label: t('navSystemOverview'), icon: Activity },
      { id: 'analytics', label: t('navAnalytics'), icon: BrainCircuit },
      { id: 'chws', label: t('navCHWActivity'), icon: Users },
      { id: 'referrals', label: t('navReferrals'), icon: Hospital },
      { id: 'reports', label: t('navReports'), icon: FileText }
    ],
    admin: [
      { id: 'overview', label: t('navSystemOverview'), icon: Activity },
      { id: 'test_lab', label: t('navTestLab'), icon: FlaskConical, badge: t('navBadgeCdss') },
      { id: 'users', label: t('navUsers'), icon: Users },
      { id: 'hospitals', label: t('navHospitals'), icon: Hospital },
      { id: 'ml_config', label: t('navClinicalCutoffs'), icon: BrainCircuit },
      { id: 'fhir', label: t('navFHIR'), icon: Database, badge: t('navBadgeLoinc') },
      { id: 'audit', label: t('navAuditLogs'), icon: ShieldCheck }
    ]
  };

  const currentNavItems = navConfigs[userRole] || navConfigs.chw;
  const currentRoleMeta = roleMeta[userRole] || roleMeta.chw;

  const handleResetDemo = async () => {
    if (window.confirm(t('resetDemoConfirm'))) {
      await resetDemoData();
      window.location.reload();
    }
  };

  return (
    <div className="authenticated-app-shell">
      <a className="skip-link" href="#main-content">{t('skipToMain')}</a>
      {currentUser?.source === 'local_demo' && (
        <div 
          className="demo-mode-persistent-banner"
          style={{
            backgroundColor: '#f59e0b',
            color: '#0f172a',
            padding: '8px 16px',
            fontSize: '12px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            borderBottom: '1px solid #d97706',
            position: 'sticky',
            top: 0,
            zIndex: 100
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              backgroundColor: '#0f172a',
              color: '#fbbf24',
              padding: '2px 6px',
              borderRadius: '4px',
              fontSize: '10px',
              fontFamily: 'monospace',
              letterSpacing: '0.05em'
            }}>
              {t('demoModeTag')}
            </span>
            <span>{t('demoModeBanner')}</span>
          </div>
          <button
            type="button"
            onClick={handleResetDemo}
            style={{
              backgroundColor: '#0f172a',
              color: '#fef3c7',
              border: 'none',
              borderRadius: '4px',
              padding: '4px 10px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            {t('resetDemoData')}
          </button>
        </div>
      )}
      {/* TOPBAR */}
      <header className="shell-topbar">
        <button
          className="shell-mobile-menu-btn"
          type="button"
          onClick={() => setShowMobileNav((open) => !open)}
          aria-label={showMobileNav ? t('closeMenu') : t('openMenu')}
          aria-expanded={showMobileNav}
          aria-controls="primary-sidebar"
        >
          {showMobileNav ? <X size={20} /> : <Menu size={20} />}
        </button>

        <div className="shell-brand">
          <div className="brand-icon-box" style={{ width: 34, height: 34 }}>
            <Heart size={18} />
          </div>
          <div>
            <span className="shell-brand-name">{t('appTitle')}</span>
            <span className="shell-brand-sub">{currentRoleMeta.title}</span>
          </div>
        </div>

        {/* Global Search */}
        {(userRole === 'chw' || userRole === 'supervisor' || userRole === 'doctor') && (
          <div className="shell-search-box">
            <Search size={14} className="text-slate-400" />
            <input 
              type="text" 
              placeholder={t('searchPlaceholder')}
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              className="shell-search-input text-xs"
            />
            {globalSearch && (
              <button 
                type="button"
                onClick={() => setGlobalSearch('')}
                className="shell-search-clear"
                aria-label={t('clearAll')}
              >
                ✕
              </button>
            )}
          </div>
        )}

        <div className="shell-topbar-right">
          <div
            className={`shell-connectivity-badge network ${syncState.isOnline ? 'online' : 'offline'}`}
            role="status"
            aria-label={syncState.isOnline ? t('networkOnline') : t('networkOffline')}
            title={syncState.isOnline ? t('networkOnline') : t('networkOffline')}
          >
            {syncState.isOnline ? <Wifi size={14} aria-hidden="true" /> : <WifiOff size={14} aria-hidden="true" />}
            <span>{syncState.isOnline ? t('networkOnline') : t('networkOffline')}</span>
          </div>
          {/* Live Sync Status Indicator */}
          {isOffline || !syncState.isOnline ? (
            <button 
              type="button"
              className="shell-connectivity-badge offline"
              onClick={toggleOffline}
              title={isOffline && syncState.isOnline ? t('cloudPaused') : t('cloudUnavailable')}
            >
              <Database size={14} />
              <span>{isOffline && syncState.isOnline ? t('cloudPaused') : t('cloudUnavailable')} ({syncState.pendingCount || offlineQueueCount || 0})</span>
            </button>
          ) : syncState.status === 'syncing' ? (
            <button 
              type="button"
              className="shell-connectivity-badge syncing"
              title={t('cloudSyncing')}
            >
              <RefreshCw size={14} className="animate-spin text-amber-700" />
              <span>{t('cloudSyncing')}</span>
            </button>
          ) : syncState.status === 'error' ? (
            <button 
              type="button"
              className="shell-connectivity-badge offline"
              onClick={handleManualSync}
              title={syncState.lastError || t('cloudUnavailable')}
            >
              <AlertCircle size={14} />
              <span>{t('syncIssue')} ({syncState.pendingCount})</span>
            </button>
          ) : !isSupabaseConfigured ? (
            <button 
              type="button"
              className="shell-connectivity-badge offline"
              title={t('localOnly')}
            >
              <Database size={14} />
              <span>{t('localOnly')}</span>
            </button>
          ) : (
            <button 
              type="button"
              className="shell-connectivity-badge online"
              onClick={toggleOffline}
              title={t('cloudConnected')}
            >
              <Wifi size={14} />
              <span>{syncState.pendingCount > 0 ? `${syncState.pendingCount} ${t('pendingLabel')}` : t('cloudConnected')}</span>
            </button>
          )}

          {/* Sync Conflicts Alert */}
          {syncState.conflictsCount > 0 && (
            <button 
              type="button"
              className="badge badge-risk-critical text-2xs cursor-pointer flex items-center gap-1 py-1 px-2"
              onClick={() => setActiveNav('offline')}
              title={t('conflictsLabel')}
            >
              <AlertCircle size={12} />
              <span>{t('conflictsLabel')} ({syncState.conflictsCount})</span>
            </button>
          )}

          {/* Sync Trigger */}
          {(syncState.pendingCount > 0 || offlineQueueCount > 0) && (
            <button 
              type="button"
              className="shell-sync-btn"
              onClick={handleManualSync}
              disabled={syncState.status === 'syncing'}
              title={t('syncNow')}
            >
              <RefreshCw size={12} className={syncState.status === 'syncing' ? 'animate-spin' : ''} />
              <span>{t('syncNow')} ({syncState.pendingCount || offlineQueueCount})</span>
            </button>
          )}

          {/* PWA Install Button */}
          {canInstallPWA && (
            <button 
              type="button"
              className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1.5"
              onClick={handleInstallClick}
              title={t('installAppTitle')}
            >
              <Download size={13} className="text-sky-600" />
              <span>{t('installApp')}</span>
            </button>
          )}

          {/* Language Selector Dropdown */}
          <LanguageSwitcher variant="compact" />

          {onOpenAiCopilot && (
            <button
              type="button"
              className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1.5 shell-ai-copilot-btn"
              onClick={onOpenAiCopilot}
              title={t('aiCopilotTitle')}
              aria-label={t('aiCopilotBtn')}
            >
              <Sparkles size={14} className="text-sky-600 flex-shrink-0" aria-hidden="true" />
              <span>{t('aiCopilotBtn')}</span>
            </button>
          )}
          {/* Notifications Trigger */}
          <button 
            type="button"
            className="shell-icon-btn"
            onClick={onOpenNotifications}
            title={t('alertsTooltip')}
            aria-label={t('alertsTooltip')}
          >
            <Bell size={16} />
            {unreadNotifications > 0 && (
              <span className="shell-notif-dot">{unreadNotifications}</span>
            )}
          </button>

          {/* Theme Toggle */}
          <button 
            type="button"
            className="shell-icon-btn"
            onClick={toggleTheme}
            title={t('toggleThemeTooltip')}
            aria-label={t('toggleThemeTooltip')}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          {/* User Profile & Logout */}
          <div className="shell-user-block">
            <div className="shell-avatar">
              {currentUser?.name ? currentUser.name.charAt(0) : 'U'}
            </div>
            <div className="shell-user-text">
              <span className="shell-user-name">{currentUser?.name || t('staffUser')}</span>
              <span className="shell-user-role">{currentRoleMeta.badge}</span>
            </div>
            <button 
              className="btn btn-danger-outline text-xs py-1 px-2.5"
              onClick={onLogout}
              title={t('signOut')}
            >
              <LogOut size={13} />
              <span>{t('signOut')}</span>
            </button>
          </div>
        </div>
        <details className="shell-mobile-actions">
          <summary className="shell-mobile-actions-trigger" aria-label={t('moreActions')}>
            <MoreHorizontal size={20} aria-hidden="true" />
          </summary>
          <div className="shell-mobile-actions-menu">
            <LanguageSwitcher variant="compact" />
            {onOpenAiCopilot && (
              <button
                type="button"
                className="shell-icon-btn"
                onClick={onOpenAiCopilot}
                aria-label={t('aiCopilotBtn')}
              >
                <Sparkles size={16} className="text-sky-600" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="shell-icon-btn"
              onClick={onOpenNotifications}
              aria-label={t('alertsTooltip')}
            >
              <Bell size={16} />
              {unreadNotifications > 0 && <span className="shell-notif-dot">{unreadNotifications}</span>}
            </button>
            <button
              type="button"
              className="shell-icon-btn"
              onClick={toggleTheme}
              aria-label={t('toggleThemeTooltip')}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </details>
      </header>

      {/* APP BODY */}
      <div className="shell-body">
        {/* SIDEBAR NAVIGATION */}
        {showMobileNav && (
          <button
            type="button"
            className="shell-sidebar-backdrop"
            onClick={() => setShowMobileNav(false)}
            aria-label={t('closeMenu')}
          />
        )}
        <aside id="primary-sidebar" className={`shell-sidebar ${showMobileNav ? 'is-open' : ''}`}>
          <div className="sidebar-role-header">
            <span className="metric-label text-2xs block mb-1">{t('activeWorkspace')}</span>
            <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 flex items-center gap-2.5">
              <currentRoleMeta.icon size={18} className="text-sky-700" />
              <div>
                <strong className="text-xs text-slate-900 block font-bold leading-tight">
                  {currentRoleMeta.title}
                </strong>
                <span className="text-3xs text-sky-700 font-semibold">{t('verifiedSession')}</span>
              </div>
            </div>
          </div>

          <nav className="sidebar-nav">
            <span className="metric-label text-2xs block px-2 mb-1">{t('navigationLabel')}</span>
            {currentNavItems.map(item => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    setActiveNav(item.id);
                    setShowMobileNav(false);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon size={16} />
                  <span className="flex-1 text-left">{item.label}</span>
                  {item.badge && <span className="badge badge-primary text-3xs">{item.badge}</span>}
                  {item.count !== undefined && item.count > 0 && (
                    <span className="badge badge-risk-high text-3xs">{item.count}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Dedicated Roomy User Profile & Sign Out Footer */}
          <div className="mt-auto pt-3 border-t border-slate-200 space-y-2.5">
            <div className="shell-sidebar-user">
              <div className="shell-avatar" style={{ width: 44, height: 44, minWidth: 44, flexBasis: 44, fontSize: '1rem' }}>
                {currentUser?.name ? currentUser.name.charAt(0) : 'U'}
              </div>
              <div className="shell-sidebar-user-meta">
                <strong className="shell-sidebar-user-name block">{currentUser?.name || t('staffUser')}</strong>
                <span className="shell-sidebar-user-email block">{currentUser?.email || ''}</span>
              </div>
            </div>
            <button 
              type="button"
              className="btn btn-danger-outline text-xs w-full flex items-center justify-center gap-2"
              onClick={onLogout}
              title={t('signOut')}
            >
              <LogOut size={15} />
              <span>{t('signOut')}</span>
            </button>
          </div>
        </aside>

        {/* MAIN WORKSPACE CONTENT */}
        <main id="main-content" className="shell-main-content" tabIndex="-1">
          {children}
        </main>
      </div>
    </div>
  );
}
