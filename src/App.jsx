import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import LandingPage from './components/public/LandingPage';
import SignInPage from './components/auth/SignInPage';
import AppShell from './components/layout/AppShell';
import RoleGuard from './components/auth/RoleGuard';

// Route-Based Code Splitting: CHWs on rural 3G do not download monolithic Doctor/Supervisor/Admin code
const CHWPortal = lazy(() => import('./components/chw/CHWPortal'));
const DoctorPortal = lazy(() => import('./components/doctor/DoctorPortal'));
const SupervisorDashboard = lazy(() => import('./components/supervisor/SupervisorDashboard'));
const AdminPortal = lazy(() => import('./components/admin/AdminPortal'));
const PatientPortal = lazy(() => import('./components/patient/PatientPortal'));

import NotificationsDrawer from './components/shared/NotificationsDrawer';
import AIClinicalPanel from './components/shared/AIClinicalPanel';
import { Sparkles, X } from 'lucide-react';
import { ToastProvider, useToast } from './components/shared/ToastContainer';
import { LanguageProvider, useLanguage } from './components/shared/LanguageContext';
import ErrorBoundary from './components/shared/ErrorBoundary';

import {
  INITIAL_CHWS,
  INITIAL_AUDIT_LOGS
} from './data/initialData';
import { assessPatientRisk } from './utils/predictionEngine';
import {
  requestPasswordReset,
  restoreAuthenticatedUser,
  signInWithRole,
  signOutAuthenticatedUser,
} from './lib/auth';
import {
  fetchPatients,
  savePatient,
  deletePatient,
  saveReferral,
  updateReferralStatus,
  savePrescriptions,
  saveCounsellingSession,
  logAuditEvent
} from './lib/db';
import {
  initSyncEngine,
  executeSync,
  setSyncUser,
  setManualOfflineMode,
  subscribeSyncStatus
} from './lib/sync/syncEngine';
import { getPendingSyncQueue, clearLocalDataIfClean } from './lib/db/dexieDb';
import { addNotification, clearAllNotifications, countUnreadNotifications, deleteNotification, loadNotifications, markAllNotificationsRead, markNotificationRead, saveNotifications } from './lib/notifications/notificationStore';
import { getNotificationPermissionState, requestNotificationPermission, showBrowserNotification } from './lib/notifications/browserNotifications';

function PortalFallback() {
  let lang;
  try { lang = localStorage.getItem('chw_app_language') || 'en'; } catch { lang = 'en'; }
  return (
    <div className="card-box p-8 text-center text-slate-500 animate-pulse">
      <div className="w-8 h-8 rounded-full border-2 border-sky-600 border-t-transparent animate-spin mx-auto mb-3" />
      <span className="text-xs font-semibold">{lang === 'hi' ? 'लोड हो रहा है...' : lang === 'kn' ? 'ಲೋಡ್ ಆಗುತ್ತಿದೆ...' : lang === 'mr' ? 'लोड होत आहे...' : 'Loading...'}</span>
    </div>
  );
}

function getDefaultNavSection(role) {
  if (role === 'doctor') return 'triage';
  if (role === 'patient' || role === 'supervisor' || role === 'admin') return 'overview';
  return 'home';
}

function AppContent() {
  const { toastSuccess, toastInfo, toastWarning, toastError } = useToast();
  const { t } = useLanguage();

  // Session State: Default to null on fresh load (Public Landing)
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const savedSession = sessionStorage.getItem('chw_auth_session');
      return savedSession ? JSON.parse(savedSession) : null;
    } catch {
      return null;
    }
  });

  const [currentView, setCurrentView] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        const hash = window.location.hash || '';
        if (hash.includes('type=recovery') || hash.includes('reset')) return 'auth';
      }
      const savedSession = sessionStorage.getItem('chw_auth_session');
      return savedSession ? 'app' : 'landing'; // 'landing' | 'auth' | 'app'
    } catch {
      return 'landing';
    }
  });

  const [userRole, setUserRole] = useState(() => {
    try {
      const savedSession = sessionStorage.getItem('chw_auth_session');
      if (savedSession) {
        const parsed = JSON.parse(savedSession);
        return parsed.role || 'chw';
      }
      return 'chw';
    } catch {
      return 'chw';
    }
  });

  const [activeNavSection, setActiveNavSection] = useState(() => new URLSearchParams(window.location.search).get('section') || 'home');
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      if (hash.includes('type=recovery') || hash.includes('reset')) return 'reset';
    }
    return 'signin';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleHashChange = () => {
      const hash = window.location.hash || '';
      if (hash.includes('type=recovery') || hash.includes('reset')) {
        setAuthMode('reset');
        setCurrentView('auth');
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    restoreAuthenticatedUser()
      .then((restoredUser) => {
        if (!restoredUser) return;
        setCurrentUser(restoredUser);
        setUserRole(restoredUser.role);
        const urlSection = typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('section')
          : null;
        if (!urlSection) {
          setActiveNavSection(getDefaultNavSection(restoredUser.role));
        }
        setCurrentView('app');
      })
      .catch(() => {})
      .finally(() => setAuthReady(true));
  }, []);

  // Theme State with localStorage persistence
  const [theme, setTheme] = useState(() => {
    try {
      const savedTheme = localStorage.getItem('chw_app_theme');
      return savedTheme === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [manualOffline, setManualOffline] = useState(false);
  const [deviceOnline, setDeviceOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const isOffline = manualOffline || !deviceOnline;
  const [globalSearch, setGlobalSearch] = useState('');

  // User-scoped patient dataset
  const [patients, setPatients] = useState([]);
  const [notifications, setNotifications] = useState(() => loadNotifications(currentUser?.id));
  const [showNotificationsDrawer, setShowNotificationsDrawer] = useState(false);
  const [showAiCopilotDrawer, setShowAiCopilotDrawer] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState(getNotificationPermissionState);
  const [systemNotificationsEnabled, setSystemNotificationsEnabled] = useState(() => localStorage.getItem(`chw_system_notifications:${currentUser?.id || 'anonymous'}`) === 'true');
  const notificationsRef = useRef(notifications);
  const notificationSettingsRef = useRef({ permission: notificationPermission, enabled: systemNotificationsEnabled });
  const currentUserRef = useRef(currentUser);
  const isOfflineRef = useRef(isOffline);
  const lastSyncGenerationRef = useRef(0);
  const hydratedUserIdRef = useRef(null);

  useEffect(() => {
    notificationsRef.current = notifications;
    notificationSettingsRef.current = { permission: notificationPermission, enabled: systemNotificationsEnabled };
  }, [notifications, notificationPermission, systemNotificationsEnabled]);

  useEffect(() => {
    currentUserRef.current = currentUser;
    isOfflineRef.current = isOffline;
  }, [currentUser, isOffline]);

  // Keep device online/offline state synchronized with browser network events
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onBrowserOnline = () => setDeviceOnline(true);
    const onBrowserOffline = () => setDeviceOnline(false);
    window.addEventListener('online', onBrowserOnline);
    window.addEventListener('offline', onBrowserOffline);
    return () => {
      window.removeEventListener('online', onBrowserOnline);
      window.removeEventListener('offline', onBrowserOffline);
    };
  }, []);

  const [chwList] = useState(INITIAL_CHWS);

  const [offlineQueue, setOfflineQueue] = useState([]);

  const [syncLogs, setSyncLogs] = useState(() => {
    try {
      const saved = localStorage.getItem('chw_sync_logs');
      return saved ? JSON.parse(saved) : [
        { id: 'L-9101', timestamp: '2026-06-12 09:30 AM', type: 'Daily Batch Sync', count: 2, device: 'CHW Handheld Tablet #1' },
        { id: 'L-9102', timestamp: '2026-06-11 04:15 PM', type: 'Instant Sync', count: 1, device: 'CHW Handheld Tablet #2' }
      ];
    } catch {
      return [
        { id: 'L-9101', timestamp: '2026-06-12 09:30 AM', type: 'Daily Batch Sync', count: 2, device: 'CHW Handheld Tablet #1' },
        { id: 'L-9102', timestamp: '2026-06-11 04:15 PM', type: 'Instant Sync', count: 1, device: 'CHW Handheld Tablet #2' }
      ];
    }
  });

  const [auditLogs] = useState(INITIAL_AUDIT_LOGS);

  const refreshPendingQueue = async () => {
    try {
      const pending = await getPendingSyncQueue();
      setOfflineQueue(Array.isArray(pending) ? pending : []);
    } catch {
      setOfflineQueue([]);
    }
  };

  useEffect(() => {
    let active = true;
    if (!currentUser) {
      hydratedUserIdRef.current = null;
      return;
    }

    fetchPatients(currentUser, { forceOffline: isOfflineRef.current })
      .then((dbPatients) => {
        if (active && Array.isArray(dbPatients)) {
          hydratedUserIdRef.current = currentUser.id;
          setPatients(dbPatients);
          const today = new Date().toISOString().slice(0, 10);
          const due = dbPatients.filter(patient => {
            const date = patient.followUpDate || patient.follow_up_date;
            return date && String(date).slice(0, 10) <= today;
          });
          const newDue = due.map(patient => ({
              id: `follow-up-${patient.id}-${today}`,
              entityId: patient.id,
              dedupeKey: `follow-up:${currentUser.id}:${patient.id}:${today}`,
              titleKey: 'notificationFollowUpDue',
              messageKey: 'notificationFollowUpDueBody',
              time: 'Today', type: 'FOLLOW_UP', deepLink: 'patients'
            })).filter(item => !notificationsRef.current.some(existing => existing.dedupeKey === item.dedupeKey));
          if (newDue.length) {
            setNotifications(current => newDue.reduce((items, notification) => addNotification(items, notification), current));
            toastWarning(t('notificationFollowUpDue'));
            if (notificationSettingsRef.current.enabled && notificationSettingsRef.current.permission === 'granted') {
              newDue.forEach(notification => showBrowserNotification({ ...notification, title: t(notification.titleKey), browserBody: t('browserAlertBody') }, (clicked) => {
                if (clicked.deepLink) setActiveNavSection(clicked.deepLink);
                setShowNotificationsDrawer(true);
              }));
            }
          }
        }
      })
      .catch((err) => {
        console.warn('Could not initialize patients for user:', err);
        if (active) setPatients([]);
      });

    getPendingSyncQueue()
      .then((pending) => {
        if (active) setOfflineQueue(Array.isArray(pending) ? pending : []);
      })
      .catch(() => {
        if (active) setOfflineQueue([]);
      });

    return () => { active = false; };
  }, [currentUser, t, toastWarning]);

  // Real-time automatic synchronization engine bound to active user
  useEffect(() => {
    setSyncUser(currentUser);
    const cleanup = initSyncEngine(currentUser);
    const unsubSync = subscribeSyncStatus((state) => {
      refreshPendingQueue();
      if (
        currentUserRef.current &&
        state.syncGeneration > lastSyncGenerationRef.current
      ) {
        lastSyncGenerationRef.current = state.syncGeneration;
        fetchPatients(currentUserRef.current, { forceOffline: isOfflineRef.current })
          .then((refreshed) => {
            if (Array.isArray(refreshed)) {
              setPatients(refreshed);
            }
          })
          .catch(() => {});
        if (state.lastPushedCount > 0) {
          const newLog = {
            id: 'L-' + Math.floor(9000 + Math.random() * 999),
            timestamp: new Date().toLocaleString(),
            type: 'Auto Cloud Sync',
            count: state.lastPushedCount,
            device: 'CHW Handheld Field App'
          };
          setSyncLogs(prev => [newLog, ...prev]);
          toastSuccess(`${t('syncSuccessPrefix')} ${state.lastPushedCount} ${t('syncSuccessSuffix')}`);
        }
      }
    });
    return () => {
      if (unsubSync) unsubSync();
      if (cleanup) cleanup();
    };
  }, [currentUser, t, toastSuccess]);

  // Sync state changes to scoped localStorage only after initial hydration for this user
  useEffect(() => {
    if (!currentUser?.id || hydratedUserIdRef.current !== currentUser.id) return;
    try {
      localStorage.setItem(`chw_patients_${currentUser.id}`, JSON.stringify(patients));
    } catch (e) {
      console.error('Failed to persist scoped patients:', e);
    }
  }, [patients, currentUser?.id]);

  useEffect(() => {
    try {
      localStorage.setItem('chw_sync_logs', JSON.stringify(syncLogs));
    } catch (e) {
      console.error('Failed to persist sync logs:', e);
    }
  }, [syncLogs]);

  // Sync theme to root and persist
  useEffect(() => {
    try {
      localStorage.setItem('chw_app_theme', theme);
      document.documentElement.setAttribute('data-theme', theme);
      const root = document.getElementById('root');
      if (root) {
        root.className = theme === 'dark' ? 'theme-dark' : 'theme-light';
      }
    } catch (e) {
      console.error('Failed to save theme:', e);
    }
  }, [theme]);

  useEffect(() => {
    saveNotifications(currentUser?.id, notifications);
  }, [currentUser?.id, notifications]);

  const publishNotification = (notification) => {
    setNotifications((current) => addNotification(current, notification));
    if (systemNotificationsEnabled && notificationPermission === 'granted') {
      showBrowserNotification({ ...notification, title: t(notification.titleKey) || notification.title, browserBody: t('browserAlertBody') }, (clicked) => {
        if (clicked.deepLink) setActiveNavSection(clicked.deepLink);
        setShowNotificationsDrawer(true);
      });
    }
  };

  const handleToggleSystemNotifications = async () => {
    if (systemNotificationsEnabled) {
      setSystemNotificationsEnabled(false);
      localStorage.setItem(`chw_system_notifications:${currentUser?.id || 'anonymous'}`, 'false');
      return;
    }
    const permission = await requestNotificationPermission();
    setNotificationPermission(permission);
    if (permission === 'granted') {
      setSystemNotificationsEnabled(true);
      localStorage.setItem(`chw_system_notifications:${currentUser?.id || 'anonymous'}`, 'true');
    }
  };

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined;
    const handleNotificationClick = (event) => {
      if (event.data?.type !== 'CHW_NOTIFICATION_CLICK') return;
      if (event.data.deepLink) setActiveNavSection(event.data.deepLink);
      setShowNotificationsDrawer(true);
    };
    navigator.serviceWorker.addEventListener('message', handleNotificationClick);
    return () => navigator.serviceWorker.removeEventListener('message', handleNotificationClick);
  }, []);

  // -------------------------------------------------------------
  // AUTH HANDLERS
  // -------------------------------------------------------------
  const handleLogin = (userObj) => {
    setCurrentUser(userObj);
    setNotifications(loadNotifications(userObj.id));
    setSystemNotificationsEnabled(localStorage.getItem(`chw_system_notifications:${userObj.id || 'anonymous'}`) === 'true');
    setUserRole(userObj.role || 'chw');
    setActiveNavSection(getDefaultNavSection(userObj.role));
    setCurrentView('app');
    toastSuccess(`${t('welcomeBackPrefix')} ${userObj.name}!`);
    try {
      sessionStorage.setItem('chw_auth_session', JSON.stringify(userObj));
    } catch (e) {
      console.error('Failed to save session:', e);
    }
  };

  const handleAuthenticate = async (credentials) => {
    const authenticatedUser = await signInWithRole(credentials);
    handleLogin(authenticatedUser);
  };

  const handlePasswordReset = async (email) => {
    return await requestPasswordReset(email);
  };

  const handleLogout = async () => {
    try {
      const pending = await getPendingSyncQueue();
      if (pending && pending.length > 0) {
        const confirmed = window.confirm(
          `Notice: You have ${pending.length} unsynced record(s) stored locally on this device.\n\n` +
          `If you log out now, local data cannot be synced to the clinic central registry until you sign back in.\n\n` +
          `Do you still want to proceed with signing out?`
        );
        if (!confirmed) return;
      } else {
        await clearLocalDataIfClean();
      }
    } catch (e) {
      console.warn('Sync queue check on logout notice:', e);
    }

    try {
      await signOutAuthenticatedUser();
    } catch (e) {
      console.error('Sign out error:', e);
    }
    setSyncUser(null);
    setCurrentUser(null);
    setNotifications(loadNotifications(null));
    setSystemNotificationsEnabled(localStorage.getItem('chw_system_notifications:anonymous') === 'true');
    setUserRole('chw');
    setPatients([]);
    setOfflineQueue([]);
    setActiveNavSection('home');
    setCurrentView('landing');
    setShowNotificationsDrawer(false);
    toastInfo(t('signedOutMsg'));
    try {
      sessionStorage.removeItem('chw_auth_session');
    } catch (e) {
      console.error('Failed to clear session:', e);
    }
  };

  // -------------------------------------------------------------
  // PATIENT MUTATION HANDLERS (Connected to Offline-First Database Layer)
  // -------------------------------------------------------------
  const handleSavePatient = async (patientRecord) => {
    const evaluation = assessPatientRisk(patientRecord);
    const isHighRisk = evaluation.overallRiskLevel === 'High' || evaluation.overallRiskLevel === 'Critical' || (parseFloat(patientRecord.systolic) >= 180);

    const evaluatedRecord = {
      ...patientRecord,
      evaluation,
      isPriority: isHighRisk,
      followUpDate: isHighRisk
        ? new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        : (patientRecord.followUpDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0])
    };

    // Always reflect the saved patient immediately in UI state (online & offline)
    let savedRecord = evaluatedRecord;
    try {
      savedRecord = await savePatient(evaluatedRecord, currentUser, { forceOffline: isOffline });
      await logAuditEvent(
        'SCREENING_SAVED',
        'visits',
        evaluatedRecord.id,
        `Recorded vitals encounter BP ${evaluatedRecord.systolic}/${evaluatedRecord.diastolic}`,
        currentUser
      );
    } catch (err) {
      console.error('Error saving patient to database layer:', err);
      toastError(`${t('cloudSaveErrorPrefix')} ${err.message || ''}`);
    }

    setPatients(prev => {
      const index = prev.findIndex(p => p.id === savedRecord.id);
      if (index >= 0) {
        const next = [...prev];
        next[index] = savedRecord;
        return next;
      }
      return [savedRecord, ...prev];
    });

    await refreshPendingQueue();

    if (isHighRisk) {
      const highRiskNotif = {
        id: 'n-' + Date.now(),
        titleKey: 'notificationHighRisk',
        messageKey: 'notificationHighRiskBody',
        time: 'Just now',
        type: 'CRITICAL_ALERT',
        read: false
      };
      highRiskNotif.entityId = savedRecord.id;
      highRiskNotif.dedupeKey = `critical:${savedRecord.id}:${new Date().toISOString().slice(0, 10)}`;
      highRiskNotif.deepLink = 'screening';
      publishNotification(highRiskNotif);
      toastWarning(`${t('highRiskFlaggedPrefix')} ${savedRecord.name} (${evaluation.overallRiskLevel})`);
    } else if (isOffline || savedRecord.syncStatus === 'pending') {
      if (savedRecord.syncError) {
        toastWarning(`${t('offlineQueuedToast')} (${savedRecord.syncError})`);
      } else {
        toastInfo(t('offlineQueuedToast'));
      }
    } else {
      toastSuccess(`${t('patientSavedPrefix')} ${savedRecord.name}`);
    }

    if (!isOffline && savedRecord.syncStatus === 'synced') {
      const logEntry = {
        id: 'L-' + Math.floor(9000 + Math.random() * 999),
        timestamp: new Date().toLocaleString(),
        type: isHighRisk ? 'High-Risk Priority Sync' : 'Instant Sync',
        count: 1,
        device: 'CHW Handheld Field App'
      };
      setSyncLogs(prev => [logEntry, ...prev]);
    }
  };

  const handleDeletePatient = async (patientId) => {
    if (window.confirm(t('confirmDeletePatient'))) {
      try {
        await deletePatient(patientId, currentUser, { forceOffline: isOffline });
        await logAuditEvent('PATIENT_DELETED', 'patients', patientId, 'Patient record soft deleted', currentUser);
        setPatients(prev => prev.filter(p => p.id !== patientId));
        await refreshPendingQueue();
        toastInfo(`${t('patientRemovedPrefix')} ${patientId}`);
      } catch (err) {
        console.error('Delete patient error:', err);
        toastError(`${t('patientDeleteFailedPrefix')} ${patientId}: ${err.message || ''}`);
      }
    }
  };

  const handleUpdatePatientMedicines = async (patientId, newMedicines) => {
    try {
      await savePrescriptions(patientId, newMedicines);
      await logAuditEvent('PRESCRIPTIONS_UPDATED', 'prescriptions', patientId, `Updated ${newMedicines.length} medication orders`, currentUser);
    } catch (err) {
      console.warn('Save prescriptions error:', err);
    }

    setPatients(prev => prev.map(p => {
      if (p.id === patientId) {
        return { ...p, medicines: newMedicines };
      }
      return p;
    }));
    toastSuccess(t('medOrdersUpdated'));
    return newMedicines;
  };

  const handleAddReport = (patientId, newReport) => {
    setPatients(prev => prev.map(p => {
      if (p.id === patientId) {
        return { ...p, reports: [newReport, ...(p.reports || [])] };
      }
      return p;
    }));
    toastSuccess(t('clinicalReportUploaded'));
  };

  const handleSaveCounsellingSession = async (patientId, sessionRecord) => {
    try {
      await saveCounsellingSession(patientId, sessionRecord);
      await logAuditEvent('COUNSELLING_RECORDED', 'counselling_sessions', patientId, `ThinkLets session ${sessionRecord.scriptId || ''} completed`, currentUser);
    } catch (err) {
      console.warn('Save counselling error:', err);
    }

    setPatients(prev => prev.map(p => {
      if (p.id === patientId) {
        return { ...p, counsellingHistory: [sessionRecord, ...(p.counsellingHistory || [])] };
      }
      return p;
    }));
    toastSuccess(t('counsellingRecorded'));
  };

  const handleSaveReferral = async (patientId, referralObj) => {
    try {
      await saveReferral(patientId, referralObj);
      await logAuditEvent('REFERRAL_DISPATCHED', 'referrals', patientId, `Referral sent to ${referralObj.hospitalName}`, currentUser);
    } catch (err) {
      console.warn('Save referral error:', err);
    }

    setPatients(prev => prev.map(p => {
      if (p.id === patientId) {
        return { ...p, referral: referralObj };
      }
      return p;
    }));

    const newNotif = {
      id: 'n-' + Date.now(),
      titleKey: 'notificationReferralCreated',
      messageKey: 'notificationReferralCreatedBody',
      time: 'Just now',
      type: 'REFERRAL_UPDATE',
      read: false
    };
    newNotif.entityId = patientId;
    newNotif.dedupeKey = `referral-created:${patientId}`;
    newNotif.deepLink = 'referrals';
    publishNotification(newNotif);
    toastSuccess(`${t('referralSubmittedPrefix')} ${referralObj.hospitalName}`);
  };

  const handleApproveReferral = async (patientId, doctorNotes) => {
    try {
      await updateReferralStatus(patientId, 'approved', doctorNotes);
      await logAuditEvent('REFERRAL_APPROVED', 'referrals', patientId, doctorNotes, currentUser);
    } catch (err) {
      console.warn('Approve referral error:', err);
    }

    setPatients(prev => prev.map(p => {
      if (p.id === patientId && p.referral) {
        return {
          ...p,
          referral: { ...p.referral, status: 'Approved', notes: doctorNotes }
        };
      }
      return p;
    }));
    toastSuccess(`${t('referralApprovedPrefix')} ${patientId}`);
    publishNotification({
      id: `referral-approved-${patientId}-${Date.now()}`,
      entityId: patientId,
      dedupeKey: `referral-approved:${patientId}`,
      titleKey: 'notificationReferralApproved',
      messageKey: 'notificationReferralApprovedBody',
      time: 'Just now', type: 'REFERRAL_UPDATE', deepLink: 'referrals'
    });
    return true;
  };

  const handleRejectReferral = async (patientId, doctorNotes) => {
    try {
      await updateReferralStatus(patientId, 'declined', doctorNotes);
      await logAuditEvent('REFERRAL_DECLINED', 'referrals', patientId, doctorNotes, currentUser);
    } catch (err) {
      console.warn('Reject referral error:', err);
    }

    setPatients(prev => prev.map(p => {
      if (p.id === patientId && p.referral) {
        return {
          ...p,
          referral: { ...p.referral, status: 'Declined', notes: doctorNotes }
        };
      }
      return p;
    }));
    toastInfo(t('referralDeclinedMsg'));
    return true;
  };

  const handleSyncOfflineData = async () => {
    try {
      toastInfo(t('syncStartedToast'));
      const result = await executeSync(currentUser, { bypassBackoff: true });
      await refreshPendingQueue();

      if (result.success) {
        const refreshed = await fetchPatients(currentUser, { forceOffline: isOffline });
        if (Array.isArray(refreshed)) {
          setPatients(refreshed);
        }
        if (result.pushed > 0) {
          const newLog = {
            id: 'L-' + Math.floor(9000 + Math.random() * 999),
            timestamp: new Date().toLocaleString(),
            type: 'Outbox Sync',
            count: result.pushed,
            device: 'CHW Handheld Tablet'
          };
          setSyncLogs(prev => [newLog, ...prev]);
          toastSuccess(`${t('syncSuccessPrefix')} ${result.pushed} ${t('syncSuccessSuffix')}`);
        } else {
          toastSuccess(t('allSyncedToast'));
        }
      } else if (result.reason === 'offline') {
        toastWarning(t('syncOfflineToast'));
      } else {
        toastError(result.error || `${t('syncFailedPrefix')} ${result.failed || 1}`);
      }
    } catch (err) {
      console.error('Sync execution failure:', err);
      toastError(`${t('syncFailedPrefix')} ${err.message || ''}`);
    }
  };

  const handleToggleOfflineMode = () => {
    const nextManualOffline = !manualOffline;
    setManualOffline(nextManualOffline);
    setManualOfflineMode(nextManualOffline);
    if (nextManualOffline || !deviceOnline) {
      toastWarning(t('offlineActivatedToast'));
    } else {
      toastSuccess(t('cloudRestoredToast'));
    }
  };

  const handleRestoreBackup = (restoredPatients) => {
    setPatients(restoredPatients.map(p => ({ ...p, evaluation: assessPatientRisk(p) })));
    toastSuccess(t('backupRestoredToast'));
  };

  const unreadCount = countUnreadNotifications(notifications);

  // -------------------------------------------------------------
  // CONDITIONAL RENDERING FLOW
  // -------------------------------------------------------------

  if (!authReady) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50" aria-live="polite">
        <div className="card-box text-center p-8">
          <strong className="text-sm text-slate-900 block">{t('verifyingSessionTitle')}</strong>
          <span className="text-xs text-slate-500 mt-1 block">{t('verifyingSessionBody')}</span>
        </div>
      </main>
    );
  }

  // 1. PUBLIC LANDING PAGE
  if (!currentUser && currentView === 'landing') {
    return (
      <LandingPage
        onNavigateToAuth={(preferredRole) => {
          if (preferredRole) setUserRole(preferredRole);
          setCurrentView('auth');
        }}
      />
    );
  }

  // 2. DEDICATED AUTHENTICATION PAGE
  if (!currentUser && currentView === 'auth') {
    return (
      <SignInPage
        onLogin={handleLogin}
        onAuthenticate={handleAuthenticate}
        onResetPassword={handlePasswordReset}
        onBackToLanding={() => setCurrentView('landing')}
        initialRole={userRole}
        initialMode={authMode}
      />
    );
  }

  // 3. AUTHENTICATED APPLICATION
  return (
    <AppShell
      currentUser={currentUser}
      userRole={userRole}
      onLogout={handleLogout}
      isOffline={isOffline}
      toggleOffline={handleToggleOfflineMode}
      offlineQueueCount={offlineQueue.length}
      onSyncNow={handleSyncOfflineData}
      theme={theme}
      toggleTheme={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
      unreadNotifications={unreadCount}
      onOpenNotifications={() => setShowNotificationsDrawer(true)}
      globalSearch={globalSearch}
      setGlobalSearch={setGlobalSearch}
      activeNav={activeNavSection}
      setActiveNav={setActiveNavSection}
      onOpenAiCopilot={() => setShowAiCopilotDrawer(true)}
    >
      {/* Role-Based Portal Routing with Suspense Code Splitting */}
      <Suspense fallback={<PortalFallback />}>
        {userRole === 'chw' && (
          <RoleGuard currentUser={currentUser} requiredRole="chw" onRedirect={(r) => setUserRole(r)}>
            <CHWPortal
              patients={patients}
              onSavePatient={handleSavePatient}
              onDeletePatient={handleDeletePatient}
              onUpdatePatientMedicines={handleUpdatePatientMedicines}
              onAddReport={handleAddReport}
              onSaveCounsellingSession={handleSaveCounsellingSession}
              onSaveReferral={handleSaveReferral}
              isOffline={isOffline}
              toggleOffline={handleToggleOfflineMode}
              offlineQueue={offlineQueue}
              syncLogs={syncLogs}
              onSyncOfflineData={handleSyncOfflineData}
              onRestoreBackup={handleRestoreBackup}
              userRole={userRole}
              globalSearch={globalSearch}
              activeSection={activeNavSection}
              currentUser={currentUser}
            />
          </RoleGuard>
        )}

        {userRole === 'patient' && (
          <RoleGuard currentUser={currentUser} requiredRole="patient" onRedirect={(r) => setUserRole(r)}>
            <PatientPortal
              patients={patients}
              currentUser={currentUser}
              onSavePatient={handleSavePatient}
              activeSection={activeNavSection}
              isOffline={isOffline}
            />
          </RoleGuard>
        )}

        {userRole === 'doctor' && (
          <RoleGuard currentUser={currentUser} requiredRole="doctor" onRedirect={(r) => setUserRole(r)}>
            <DoctorPortal
              patients={patients}
              onApproveReferral={handleApproveReferral}
              onRejectReferral={handleRejectReferral}
              onUpdatePatientMedicines={handleUpdatePatientMedicines}
              onAddReport={handleAddReport}
              onSaveReferral={handleSaveReferral}
              activeSection={activeNavSection}
              isLoading={false}
              currentUser={currentUser}
              isOffline={isOffline}
            />
          </RoleGuard>
        )}

        {userRole === 'supervisor' && (
          <RoleGuard currentUser={currentUser} requiredRole="supervisor" onRedirect={(r) => setUserRole(r)}>
            <SupervisorDashboard
              patients={patients}
              chwList={chwList}
              syncLogs={syncLogs}
              activeSection={activeNavSection}
              currentUser={currentUser}
              isOffline={isOffline}
            />
          </RoleGuard>
        )}

        {userRole === 'admin' && (
          <RoleGuard currentUser={currentUser} requiredRole="admin" onRedirect={(r) => setUserRole(r)}>
            <AdminPortal
              auditLogs={auditLogs}
              patients={patients}
              activeSection={activeNavSection}
              currentUser={currentUser}
              isOffline={isOffline}
            />
          </RoleGuard>
        )}
      </Suspense>

      {/* Notifications Drawer Overlay */}
      {showNotificationsDrawer && (
        <NotificationsDrawer
          notifications={notifications}
          onClose={() => setShowNotificationsDrawer(false)}
          permissionState={notificationPermission}
          systemNotificationsEnabled={systemNotificationsEnabled}
          onToggleSystemNotifications={handleToggleSystemNotifications}
          onSelectNotification={(notification) => {
            setNotifications((current) => markNotificationRead(current, notification.id));
            setShowNotificationsDrawer(false);
            if (notification.deepLink) {
              setActiveNavSection(notification.deepLink);
            } else if (notification.type === 'CRITICAL_ALERT' || notification.type === 'MEDICATION_ALERT') {
              setActiveNavSection(userRole === 'patient' ? 'medicines' : 'patients');
            } else if (notification.type === 'REFERRAL_UPDATE' && userRole === 'chw') {
              setActiveNavSection('referrals');
            }
          }}
          onMarkRead={(id) => setNotifications(current => markNotificationRead(current, id))}
          onDeleteNotification={(id) => setNotifications(current => deleteNotification(current, id))}
          onClearAll={() => {
            setNotifications(clearAllNotifications(currentUser?.id));
            toastInfo(t('allNotificationsCleared'));
          }}
          onMarkAllRead={() => {
            setNotifications(prev => markAllNotificationsRead(prev));
            toastInfo(t('allNotificationsRead'));
          }}
        />
      )}
      {/* Global AI Copilot Drawer Overlay */}
      {showAiCopilotDrawer && (
        <div className="drawer-overlay" onClick={() => setShowAiCopilotDrawer(false)}>
          <div className="drawer-panel animate-in slide-in-from-right duration-200" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header bg-slate-900 text-white border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-300 flex items-center justify-center">
                  <Sparkles size={18} />
                </div>
                <div>
                  <h2 className="text-base font-bold text-white leading-tight">{t('aiCopilotTitle')}</h2>
                  <p className="text-2xs text-slate-300">{t('aiCopilotSubtitle')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAiCopilotDrawer(false)}
                className="btn-icon bg-slate-800 hover:bg-slate-700 text-slate-200"
                aria-label={t('closeBtn')}
              >
                <X size={18} />
              </button>
            </div>
            <div className="drawer-content space-y-4">
              <AIClinicalPanel
                task="global_assistant"
                payload={{ role: userRole, section: activeNavSection, patients }}
                title={t('aiCopilotTitle')}
                subtitle={t('aiCopilotSubtitle')}
                currentUser={currentUser}
                isOffline={isOffline}
                analysisKey={`global-${userRole}-${activeNavSection}-${patients.length}`}
              />
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <ToastProvider>
          <AppContent />
        </ToastProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
