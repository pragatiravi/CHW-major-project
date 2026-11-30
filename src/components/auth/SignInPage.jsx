import { useState, useEffect } from 'react';
import {
  Heart,
  Lock,
  Mail,
  ArrowLeft,
  ShieldCheck,
  User,
  Stethoscope,
  UserCheck,
  Activity,
  Settings,
  CheckCircle2,
  KeyRound,
  UserPlus,
  LogIn,
  AlertTriangle,
  Clock,
  Eye,
  EyeOff,
  PhoneCall,
  Database,
  HelpCircle,
  Wifi,
  WifiOff
} from 'lucide-react';
import {
  isDemoModeActive,
  getAvailableDemoCredentials,
  signUpWithCredentials,
  resendVerificationEmail,
  resetPasswordWithToken
} from '../../lib/auth';
import { getLockoutStatus } from '../../lib/authRateLimiter';
import { isSupabaseConfigured, getSupabaseDiagnostics } from '../../lib/supabaseClient';
import { useLanguage } from '../shared/LanguageContext';
import LanguageSwitcher from '../shared/LanguageSwitcher';
import { SegmentedControl } from '../shared/ui';
import { mapSupabaseAuthError } from '../../utils/supabaseErrorMapper';

export default function SignInPage({
  onAuthenticate,
  onResetPassword,
  onBackToLanding,
  initialRole = 'chw',
  initialMode = 'signin',
}) {
  const { t, language } = useLanguage();
  const isDemo = isDemoModeActive();
  const demoAccountsMap = getAvailableDemoCredentials();
  const initialCreds = isDemo && demoAccountsMap[initialRole] ? demoAccountsMap[initialRole] : { email: '', password: '' };

  const [mode, setMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      if (hash.includes('reset') || hash.includes('type=recovery')) return 'reset';
    }
    return initialMode;
  }); // 'signin' | 'signup' | 'forgot' | 'reset'
  const [accountType, setAccountType] = useState('staff'); // 'staff' | 'patient'
  const [selectedStaffRole, setSelectedStaffRole] = useState('chw');
  const [email, setEmail] = useState(initialCreds.email || '');
  const [password, setPassword] = useState(initialCreds.password || '');
  const [useDemoCredentials, setUseDemoCredentials] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState('');
  const languagePref = language || 'en';
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [canResendVerification, setCanResendVerification] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  const [lockoutSeconds, setLockoutSeconds] = useState(() => {
    const status = getLockoutStatus(initialCreds.email || '');
    return status.isLocked ? status.remainingSeconds : 0;
  });

  const diagnostics = getSupabaseDiagnostics();

  const [isDeviceOnline, setIsDeviceOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const handleOnline = () => setIsDeviceOnline(true);
    const handleOffline = () => setIsDeviceOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Brute force lockout timer
  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const interval = setInterval(() => {
      setLockoutSeconds(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          setAuthError('');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [lockoutSeconds]);

  // Password strength calculation
  const getPasswordStrength = (pwd) => {
    if (!pwd) return { score: 0, label: '', color: 'bg-slate-200', text: '' };
    let score = 0;
    if (pwd.length >= 8) score += 1;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
    if (/\d/.test(pwd)) score += 1;
    if (/[^A-Za-z0-9]/.test(pwd)) score += 1;

    if (score <= 1) return { score: 25, label: t('weak'), color: 'bg-rose-500', text: 'text-rose-600' };
    if (score <= 3) return { score: 65, label: t('fair'), color: 'bg-amber-500', text: 'text-amber-600' };
    return { score: 100, label: t('strong'), color: 'bg-emerald-500', text: 'text-emerald-600' };
  };

  const pwdStrength = getPasswordStrength(password);

  const demoAccounts = isDemo ? [
    {
      role: 'chw',
      name: 'Sunita Patil',
      title: t('roleCHW'),
      email: demoAccountsMap.chw?.email || '',
      password: demoAccountsMap.chw?.password || '',
      icon: User,
      color: 'text-sky-600',
      desc: t('roleBadgeChw')
    },
    {
      role: 'doctor',
      name: 'Dr. Ananya Roy (M.D.)',
      title: t('roleDoctor'),
      email: demoAccountsMap.doctor?.email || '',
      password: demoAccountsMap.doctor?.password || '',
      icon: Stethoscope,
      color: 'text-indigo-600',
      desc: t('roleBadgeDoctor')
    },
    {
      role: 'supervisor',
      name: 'Vikram Singh',
      title: t('roleSupervisor'),
      email: demoAccountsMap.supervisor?.email || '',
      password: demoAccountsMap.supervisor?.password || '',
      icon: Activity,
      color: 'text-amber-600',
      desc: t('roleBadgeSupervisor')
    },
    {
      role: 'admin',
      name: 'Admin Operations',
      title: t('roleAdmin'),
      email: demoAccountsMap.admin?.email || '',
      password: demoAccountsMap.admin?.password || '',
      icon: Settings,
      color: 'text-purple-600',
      desc: t('roleBadgeAdmin')
    },
    {
      role: 'patient',
      name: 'Priya Sharma',
      title: t('rolePatient'),
      email: demoAccountsMap.patient?.email || '',
      password: demoAccountsMap.patient?.password || '',
      icon: UserCheck,
      color: 'text-emerald-600',
      desc: t('roleBadgePatient')
    }
  ] : [];

  const handleFillDemoCredentials = (account) => {
    if (!isDemo) return;
    setEmail(account.email);
    setPassword(account.password);
    setUseDemoCredentials(true);
    setMode('signin');
    setAuthError('');
    const status = getLockoutStatus(account.email);
    setLockoutSeconds(status.isLocked ? status.remainingSeconds : 0);
    setAuthSuccess(`${t('loadedDemoPrefix')} ${account.name}. ${t('loadedDemoSuffix')}`);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (lockoutSeconds > 0) return;

    setAuthError('');
    setAuthSuccess('');
    setCanResendVerification(false);
    setIsSubmitting(true);

    try {
      if (mode === 'reset') {
        if (!password || password.length < 8) {
          setAuthError(t('weakPasswordError'));
          return;
        }
        await resetPasswordWithToken(password);
        setAuthSuccess(t('passwordUpdatedSuccess'));
        setMode('signin');
        setPassword('');
        if (typeof window !== 'undefined' && window.location.hash) {
          window.history.replaceState(null, '', window.location.pathname);
        }
        return;
      }

      if (mode === 'forgot') {
        const sent = await onResetPassword(email);
        if (sent) {
          setAuthSuccess(t('passwordResetSent'));
        } else {
          setAuthError(t('passwordResetFailed'));
        }
        return;
      }

      if (mode === 'signup') {
        const targetRole = accountType === 'patient' ? 'patient' : selectedStaffRole;
        const result = await signUpWithCredentials({
          email: email.trim().toLowerCase(),
          password,
          fullName: fullName.trim() || email.split('@')[0],
          role: targetRole,
          languagePref,
          phone: phone.trim(),
          village: village.trim()
        });

        setAuthSuccess(result.message || t('registrationSuccessDefault'));
        setMode('signin');
        return;
      }

      // Standard authentication
      await onAuthenticate({
        email: email.trim().toLowerCase(),
        password,
        useDemoCredentials,
      });
    } catch (error) {
      if (error?.code) console.error('[auth] Sign-in error code:', error.code);
      const friendlyError = mapSupabaseAuthError(error, language);
      setAuthError(friendlyError || error.message || t('authFailedDefault'));
      setCanResendVerification(error?.code === 'email_not_confirmed' || /email not confirmed/i.test(error?.message || ''));
      const status = getLockoutStatus(email);
      if (status.isLocked) {
        setLockoutSeconds(status.remainingSeconds);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setIsSubmitting(true);
    setAuthError('');
    try {
      await resendVerificationEmail(email);
      setAuthSuccess(t('verificationResent'));
      setCanResendVerification(false);
    } catch (error) {
      setAuthError(mapSupabaseAuthError(error, language) || error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="signin-page-wrapper">
      <a className="skip-link" href="#main-content">{t('skipToForm')}</a>

      {/* Top Header Bar with Language Switcher */}
      <header className="signin-topbar" style={{ minHeight: '64px' }}>
        <button
          type="button"
          className="btn btn-secondary text-xs flex items-center gap-1.5"
          onClick={onBackToLanding}
        >
          <ArrowLeft size={16} />
          <span>{t('returnToPublic')}</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="brand-icon-box-sm">
            <Heart className="text-sky-600" size={18} />
          </div>
          <span className="font-bold text-slate-800 text-sm hidden sm:inline">
            {t('appTitle')}
          </span>

          {/* Network Status Badge */}
          {isDeviceOnline ? (
            <span className="badge badge-success text-3xs font-semibold flex items-center gap-1 py-1 px-2">
              <Wifi size={12} className="text-emerald-700" />
              <span>{t('onlineBadge')}</span>
            </span>
          ) : (
            <span className="badge badge-danger text-3xs font-semibold flex items-center gap-1 py-1 px-2">
              <WifiOff size={12} className="text-rose-700" />
              <span>{t('offlineBadge')}</span>
            </span>
          )}

          {/* Cloud Database Status Badge */}
          {isSupabaseConfigured ? (
            <span className="badge badge-primary text-3xs font-semibold flex items-center gap-1 py-1 px-2">
              <ShieldCheck size={12} className="text-sky-700" />
              <span>{t('cloudConnectedBadge')}</span>
            </span>
          ) : (
            <span className="badge badge-warning text-3xs font-semibold flex items-center gap-1 py-1 px-2">
              <Database size={12} className="text-amber-700" />
              <span>{t('localOnlyBadge')}</span>
            </span>
          )}

          {/* Multilingual Selector */}
          <LanguageSwitcher variant="compact" />
        </div>
      </header>

      {/* Demo Banner when Demo Mode is Active */}
      {isDemo && (
        <div className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-bold flex items-center justify-between border-b border-amber-600 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="bg-slate-950 text-amber-400 px-2 py-0.5 rounded text-3xs font-mono uppercase">
              {t('demoBannerTag')}
            </span>
            <span>{t('demoBannerDesc')}</span>
          </div>
          <span className="text-3xs hidden md:inline font-normal">{t('demoBannerProdNote')}</span>
        </div>
      )}

      {/* Main Split Authentication Container */}
      <main id="main-content" className="signin-container" tabIndex="-1">
        {/* Left Column: Clinical Context & Demo Access */}
        <div className="signin-left-col">
          <div className="signin-left-content space-y-4">
            <div>
              <div className="auth-badge mb-2">
                <ShieldCheck size={14} className="text-sky-600" />
                <span>{t('verifiedClinicalPlatform')}</span>
              </div>
              <h2 className="signin-headline" style={{ fontSize: 'clamp(1.65rem, 3.2vw, 2.35rem)', lineHeight: 1.25 }}>
                {t('authHeroHeadline')}
              </h2>
              <p className="signin-subtext text-sm leading-relaxed mt-2 text-slate-600">
                {t('authHeroSubtext')}
              </p>
            </div>

            {/* Clinical Highlights Grid (>= 14px readable text) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-xl border border-slate-200 bg-white/90 shadow-xs">
                <div className="flex items-center gap-2 mb-1.5">
                  <CheckCircle2 size={18} className="text-emerald-600 flex-shrink-0" />
                  <strong className="text-sm text-slate-900">{t('ncdProtocolsTitle')}</strong>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t('ncdProtocolsDesc')}
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white/90 shadow-xs">
                <div className="flex items-center gap-2 mb-1.5">
                  <PhoneCall size={18} className="text-rose-600 flex-shrink-0" />
                  <strong className="text-sm text-slate-900">{t('emergencySosTitle')}</strong>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t('emergencySosDesc')}
                </p>
              </div>
            </div>

            {/* Offline-First Storage Guarantee */}
            <div className="p-4 rounded-xl border border-sky-100 bg-sky-50/70 text-slate-700 text-sm flex items-start gap-3">
              <Database size={18} className="text-sky-600 flex-shrink-0 mt-0.5" />
              <div>
                <strong className="text-slate-900 text-sm block">{t('offlineFirstTitle')}</strong>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  {t('offlineFirstDesc')}
                </p>
              </div>
            </div>

            {/* Plain-Language Connection Status Card (No developer jargon) */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white text-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${diagnostics.isConfigured ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                  <span className="font-bold text-sm text-slate-800">
                    {diagnostics.isConfigured ? t('cloudStatusConnected') : t('cloudStatusNotice')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDiagnostics(!showDiagnostics)}
                  className="text-xs font-semibold text-sky-700 hover:underline flex items-center gap-1"
                >
                  <HelpCircle size={14} />
                  <span>{showDiagnostics ? t('close') : t('details')}</span>
                </button>
              </div>

              {showDiagnostics && (
                <p className="text-sm text-slate-600 mt-2 leading-relaxed pt-2 border-t border-slate-100">
                  {diagnostics.isConfigured ? t('cloudStatusConnectedDesc') : t('cloudStatusLocalDesc')}
                </p>
              )}
            </div>

            {/* Quick Demo Selector (Visible when VITE_DEMO_MODE=true) */}
            {isDemo && demoAccounts.length > 0 && (
              <div className="pt-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-2">
                  {t('quickDemoAccess')}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {demoAccounts.map(account => (
                    <button
                      key={account.role}
                      type="button"
                      className="p-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-sky-300 flex items-center justify-between text-left text-sm transition-all shadow-2xs"
                      onClick={() => handleFillDemoCredentials(account)}
                      style={{ minHeight: '48px' }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <account.icon size={18} className={`${account.color} flex-shrink-0`} />
                        <div className="min-w-0">
                          <strong className="text-slate-900 block text-sm truncate">{account.name}</strong>
                          <span className="text-xs text-slate-500 block truncate">{account.title}</span>
                        </div>
                      </div>
                      <span className="text-xs text-sky-700 font-bold shrink-0 ml-2">{t('fillDemo')}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Sign In / Registration Form Card */}
        <div className="signin-right-col">
          <div className="signin-form-card">
            {/* Header with Full-Width 48px SegmentedControl */}
            <div className="signin-header space-y-3">
              <div className="auth-badge">
                <ShieldCheck size={14} className="text-sky-600" aria-hidden="true" />
                <span>{mode === 'reset' ? t('authBadgeReset') : (mode === 'signup' ? t('authBadgeRegister') : (mode === 'forgot' ? t('authBadgeRecovery') : t('authBadgeLogin')))}</span>
              </div>

              {(mode === 'signin' || mode === 'signup') && (
                <SegmentedControl
                  value={mode}
                  onChange={(nextMode) => { setMode(nextMode); setAuthError(''); setAuthSuccess(''); }}
                  ariaLabel={t('authBadgeLogin')}
                  options={[
                    { value: 'signin', label: t('signIn') },
                    { value: 'signup', label: t('registerTab') }
                  ]}
                />
              )}

              <h3 className="text-xl font-bold text-slate-900">
                {mode === 'reset'
                  ? t('setNewPasswordTitle')
                  : mode === 'signup'
                    ? t('createAccount')
                    : mode === 'forgot'
                      ? t('resetPassword')
                      : t('signInToWorkspace')}
              </h3>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                {mode === 'reset'
                  ? t('resetPasswordSubtitle')
                  : mode === 'signup'
                    ? t('registerSubtitle')
                    : mode === 'forgot'
                      ? t('forgotSubtitle')
                      : t('signinSubtitle')}
              </p>
            </div>

            {/* Lockout Warning Banner */}
            {lockoutSeconds > 0 && (
              <div className="p-3 my-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2 font-medium">
                <Clock size={16} className="text-amber-700 animate-pulse flex-shrink-0" />
                <span>{t('lockoutMessagePrefix')} <strong>{lockoutSeconds}s</strong>.</span>
              </div>
            )}

            {/* Error Message Banner */}
            {authError && (
              <div className="p-3 my-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5" role="alert">
                <AlertTriangle size={16} className="text-rose-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">
                  <strong className="block text-rose-900 font-bold mb-0.5">{t('authNoticeTitle')}</strong>
                  {authError}
                </div>
              </div>
            )}
            {canResendVerification && (
              <div className="mb-3 p-3 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-between gap-3">
                <div className="text-2xs text-sky-900">
                  <strong className="block font-semibold">{t('emailConfirmRequired')}</strong>
                  <span>{t('emailConfirmPrompt')}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary text-xs flex items-center gap-1.5 py-1.5 px-3 whitespace-nowrap shadow-xs"
                  onClick={handleResendVerification}
                  disabled={isSubmitting}
                >
                  <Mail size={14} className="text-sky-600" />
                  <span>{t('resendVerification')}</span>
                </button>
              </div>
            )}

            {/* Success Message Banner */}
            {authSuccess && (
              <div className="p-3 my-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5" role="status">
                <CheckCircle2 size={16} className="text-emerald-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1 leading-relaxed">
                  {authSuccess}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="signin-form space-y-4 mt-3">
              {/* Account Type Selector for Registration */}
              {mode === 'signup' && (
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                    {t('accountCategoryLabel')}
                  </label>
                  <div className="account-type-grid">
                    <button
                      type="button"
                      className={`account-type-card ${accountType === 'staff' ? 'active-staff' : ''}`}
                      onClick={() => setAccountType('staff')}
                      aria-pressed={accountType === 'staff'}
                    >
                      <User size={18} className="text-sky-600 flex-shrink-0" />
                      <div>
                        <strong className="text-sm text-slate-900 block font-bold">{t('staffCategoryTitle')}</strong>
                        <span className="text-xs text-slate-500 block leading-tight">{t('staffCategorySub')}</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      className={`account-type-card ${accountType === 'patient' ? 'active-patient' : ''}`}
                      onClick={() => setAccountType('patient')}
                      aria-pressed={accountType === 'patient'}
                    >
                      <UserCheck size={18} className="text-emerald-600 flex-shrink-0" />
                      <div>
                        <strong className="text-sm text-slate-900 block font-bold">{t('patientCategoryTitle')}</strong>
                        <span className="text-xs text-slate-500 block leading-tight">{t('patientCategorySub')}</span>
                      </div>
                    </button>
                  </div>

                  {accountType === 'staff' ? (
                    <div className="mt-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <label className="text-xs font-bold text-slate-700 block mb-1" htmlFor="signup-staff-role">
                        {t('targetRoleLabel')}
                      </label>
                      <select
                        id="signup-staff-role"
                        value={selectedStaffRole}
                        onChange={(e) => setSelectedStaffRole(e.target.value)}
                        className="form-input text-sm w-full"
                      >
                        <option value="chw">{t('roleCHW')}</option>
                        <option value="doctor">{t('roleDoctor')}</option>
                        <option value="supervisor">{t('roleSupervisor')}</option>
                      </select>
                      <span className="text-xs text-slate-500 block mt-1.5">
                        {t('staffPendingHint')}
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs text-emerald-800 font-medium bg-emerald-50 p-2.5 rounded border border-emerald-200">
                      ✓ {t('patientInstantHint')}
                    </p>
                  )}
                </div>
              )}

              {/* Full Name (Sign Up only) */}
              {mode === 'signup' && (
                <div className="form-group">
                  <label className="form-label text-xs font-semibold text-slate-700" htmlFor="signup-name">
                    {t('fullNameRequired')}
                  </label>
                  <div className="input-with-icon">
                    <User size={18} className="input-icon" />
                    <input
                      id="signup-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t('fullName')}
                      className="form-input text-sm"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Email Address */}
              {mode !== 'reset' && (
                <div className="form-group">
                  <label className="form-label text-xs font-semibold text-slate-700" htmlFor="auth-email">
                    {t('emailRequired')}
                  </label>
                  <div className="input-with-icon">
                    <Mail size={18} className="input-icon" />
                    <input
                      id="auth-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        const newEmail = e.target.value;
                        setEmail(newEmail);
                        setUseDemoCredentials(false);
                        setAuthError('');
                        const status = getLockoutStatus(newEmail);
                        setLockoutSeconds(status.isLocked ? status.remainingSeconds : 0);
                      }}
                      placeholder={t('emailAddress')}
                      className="form-input text-sm"
                      required
                      autoComplete="username"
                    />
                  </div>
                </div>
              )}

              {/* Password Field with Show/Hide Toggle & Strength Meter */}
              {mode !== 'forgot' && (
                <div className="form-group">
                  <div className="flex justify-between items-center mb-1">
                    <label className="form-label text-xs font-semibold text-slate-700 mb-0" htmlFor="auth-password">
                      {mode === 'reset' ? t('newPasswordRequired') : t('passwordRequired')}
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        className="text-xs text-sky-700 hover:underline font-medium"
                        onClick={() => { setMode('forgot'); setAuthError(''); setAuthSuccess(''); }}
                      >
                        {t('forgotPassword')}
                      </button>
                    )}
                  </div>
                  <div className="input-with-icon">
                    <Lock size={18} className="input-icon" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); setUseDemoCredentials(false); setAuthError(''); }}
                      placeholder={t('passwordMinLength')}
                      className="form-input text-sm has-trailing"
                      required
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    />
                    <button
                      type="button"
                      className="input-trailing-btn"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? t('hidePasswordLabel') : t('showPasswordLabel')}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  {/* Password Strength Meter on Registration */}
                  {mode === 'signup' && password.length > 0 && (
                    <div className="password-strength-container">
                      <div className="flex justify-between items-center text-xs mb-1">
                        <span className="text-slate-500">{t('passwordStrength')}:</span>
                        <span className={`font-bold ${pwdStrength.text}`}>{pwdStrength.label}</span>
                      </div>
                      <div className="password-strength-track">
                        <div
                          className={`password-strength-fill ${pwdStrength.color}`}
                          style={{ width: `${pwdStrength.score}%` }}
                        />
                      </div>
                      {password.length < 8 && (
                        <span className="text-xs text-rose-600 block mt-1">
                          {t('weakPasswordError')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Optional Phone & Village Fields for Sign Up */}
              {mode === 'signup' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="form-group">
                    <label className="form-label text-xs font-semibold text-slate-700" htmlFor="signup-phone">
                      {t('mobilePhoneLabel')}
                    </label>
                    <input
                      id="signup-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 9876543210"
                      className="form-input text-sm"
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label text-xs font-semibold text-slate-700" htmlFor="signup-village">
                      {t('villageWardLabel')}
                    </label>
                    <input
                      id="signup-village"
                      type="text"
                      value={village}
                      onChange={(e) => setVillage(e.target.value)}
                      placeholder={t('village')}
                      className="form-input text-sm"
                    />
                  </div>
                </div>
              )}

              {/* Submit Button with 48px minimum touch target */}
              <button
                type="submit"
                className="btn btn-primary text-sm w-full justify-center font-bold py-3 mt-3 shadow-md"
                disabled={isSubmitting || lockoutSeconds > 0}
              >
                {isSubmitting ? (
                  <span>{t('processingLabel')}</span>
                ) : lockoutSeconds > 0 ? (
                  <span>{t('lockedLabel')} ({lockoutSeconds}s)</span>
                ) : mode === 'signup' ? (
                  <span className="flex items-center gap-2">
                    <UserPlus size={16} />
                    {accountType === 'patient' ? t('completePatientReg') : t('submitStaffReg')}
                  </span>
                ) : mode === 'reset' ? (
                  <span className="flex items-center gap-2">
                    <KeyRound size={16} /> {t('setNewPasswordTitle')}
                  </span>
                ) : mode === 'forgot' ? (
                  <span className="flex items-center gap-2">
                    <KeyRound size={16} /> {t('sendRecoveryBtn')}
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <LogIn size={16} /> {t('signInToWorkspace')}
                  </span>
                )}
              </button>

              {(mode === 'forgot' || mode === 'reset') && (
                <button
                  type="button"
                  className="btn btn-secondary text-sm w-full justify-center mt-2"
                  onClick={() => { setMode('signin'); setAuthError(''); setAuthSuccess(''); }}
                >
                  {t('backToSignIn')}
                </button>
              )}
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
