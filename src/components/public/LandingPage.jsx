import { 
  Heart, 
  BrainCircuit, 
  WifiOff, 
  Hospital, 
  ShieldCheck, 
  Users, 
  Stethoscope, 
  UserCheck, 
  ArrowRight,
  Database,
} from 'lucide-react';
import LanguageSwitcher from '../shared/LanguageSwitcher';
import { useLanguage } from '../shared/LanguageContext';

export default function LandingPage({ 
  onNavigateToAuth 
}) {
  const { t } = useLanguage();
  const handleOpenAuth = (role) => {
    if (onNavigateToAuth) onNavigateToAuth(role);
  };

  return (
    <div className="public-landing-container">
      <a className="skip-link" href="#main-content">{t('skipToMain')}</a>
      {/* 1. PROFESSIONAL NAVIGATION TOPBAR */}
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <div className="landing-brand">
            <div className="brand-icon-box">
              <Heart size={22} />
            </div>
            <div>
              <span className="brand-title">{t('appTitle')}</span>
              <span className="brand-subtitle">{t('appSubtitle')}</span>
            </div>
          </div>

          <nav className="landing-nav-links">
            <a 
              href="#capabilities" 
              className="nav-link"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('capabilities')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              {t('landingNavCapabilities')}
            </a>
            <a 
              href="#pathway" 
              className="nav-link"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('pathway')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              {t('landingNavPathway')}
            </a>
            <a 
              href="#roles" 
              className="nav-link"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('roles')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              {t('landingNavRoles')}
            </a>
          </nav>

          <div className="landing-nav-cta" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <LanguageSwitcher variant="compact" />
            <button 
              className="btn btn-primary"
              onClick={() => handleOpenAuth('chw')}
            >
              {t('signInToWorkspace')} <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </header>

      {/* 2. HERO SECTION (2-COLUMN LAYOUT) */}
      <main id="main-content" className="landing-hero" tabIndex="-1">
        <div className="container">
          <div className="landing-hero-grid">
            {/* Left Column: Headline, Description & CTAs */}
            <div className="hero-text-column">
              <span className="hero-eyebrow">
                <BrainCircuit size={14} /> {t('appSubtitle')}
              </span>
              <h1 className="hero-headline">
                {t('landingHeroHeadline')}
              </h1>
              <p className="hero-description">
                {t('landingHeroSubheadline')}
              </p>

              <div className="hero-actions">
                <button 
                  className="btn btn-primary btn-lg"
                  onClick={() => handleOpenAuth('chw')}
                >
                  {t('launchDemo')} <ArrowRight size={16} />
                </button>
                <button 
                  className="btn btn-secondary btn-lg"
                  onClick={() => handleOpenAuth('chw')}
                >
                  {t('signInToWorkspace')}
                </button>
              </div>
              <div className="mt-4">
                <LanguageSwitcher variant="segmented" />
              </div>
            </div>

            {/* Right Column: Real Product Visual Mockup */}
            <div className="hero-visual-column">
              <div className="product-mockup-card">
                <div className="mockup-header">
                  <div>
                    <span className="text-2xs font-bold text-slate-400 uppercase tracking-wider block">{t('mockupPreviewLabel')}</span>
                    <strong className="text-base text-slate-900 font-bold block mt-0.5">Priya Sharma</strong>
                    <span className="text-xs text-slate-500 font-mono">{t('mockupSampleMeta')}</span>
                  </div>
                  <span className="badge badge-risk-high">{t('highRisk')}</span>
                </div>

                {/* Vitals Row */}
                <div className="mockup-vitals-row">
                  <div className="mockup-vital-card sky">
                    <span className="text-2xs font-bold text-sky-800 uppercase block">{t('bloodPressure')}</span>
                    <div className="text-lg font-bold text-sky-950 mt-0.5">158 / 96 <span className="text-xs font-normal text-slate-500">mmHg</span></div>
                    <span className="text-2xs text-sky-700 font-medium block mt-0.5">{t('mockupStage2Htn')}</span>
                  </div>

                  <div className="mockup-vital-card amber">
                    <span className="text-2xs font-bold text-amber-800 uppercase block">{t('bloodSugar')}</span>
                    <div className="text-lg font-bold text-amber-950 mt-0.5">142 <span className="text-xs font-normal text-slate-500">mg/dL</span></div>
                    <span className="text-2xs text-amber-700 font-medium block mt-0.5">{t('mockupFastingReading')}</span>
                  </div>
                </div>

                {/* Contributing Factor */}
                <div className="mockup-factor-box">
                  <strong className="text-slate-900 block text-xs mb-1">{t('mockupFactorsTitle')}</strong>
                  <div className="text-2xs text-slate-600 space-y-1">
                    <div>• {t('mockupFactor1')}</div>
                    <div>• {t('mockupFactor2')}</div>
                  </div>
                </div>

                {/* Action Recommendation */}
                <div className="flex justify-between items-center pt-2 border-t border-slate-100">
                  <div className="text-2xs text-slate-600">
                    {t('mockupRecommendedLabel')} <strong>{t('mockupRecommendedVal')}</strong>
                  </div>
                  <span className="badge badge-primary text-2xs">{t('mockupRecallBadge')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      {/* 3. CAPABILITY STATISTICS (4 HORIZONTAL EQUAL-HEIGHT CARDS) */}
      <section className="landing-stats-section" id="capabilities">
        <div className="container">
          <div className="stats-grid-horizontal">
            <div className="stat-card-clean">
              <div className="stat-card-number">100%</div>
              <div className="stat-card-title">{t('statOfflineTitle')}</div>
              <div className="stat-card-sub">{t('statOfflineSub')}</div>
            </div>

            <div className="stat-card-clean">
              <div className="stat-card-number">2</div>
              <div className="stat-card-title">{t('statProtocolsTitle')}</div>
              <div className="stat-card-sub">{t('statProtocolsSub')}</div>
            </div>

            <div className="stat-card-clean">
              <div className="stat-card-number">HL7 FHIR</div>
              <div className="stat-card-title">{t('statFhirTitle')}</div>
              <div className="stat-card-sub">{t('statFhirSub')}</div>
            </div>

            <div className="stat-card-clean">
              <div className="stat-card-number">5</div>
              <div className="stat-card-title">{t('statPortalsTitle')}</div>
              <div className="stat-card-sub">{t('statPortalsSub')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. FEATURE CARDS GRID (3 CLEAN CARDS) */}
      <section className="landing-section">
        <div className="container">
          <div className="section-header-center">
            <span className="section-kicker">{t('landingArchKicker')}</span>
            <h2 className="section-title">{t('landingArchTitle')}</h2>
            <p className="section-desc">
              {t('landingArchDesc')}
            </p>
          </div>

          <div className="features-grid-3">
            <div className="feature-card-clean">
              <div className="feature-icon-box">
                <BrainCircuit size={24} />
              </div>
              <h3 className="feature-heading">{t('featExplainableTitle')}</h3>
              <p className="feature-body">
                {t('featExplainableDesc')}
              </p>
            </div>

            <div className="feature-card-clean">
              <div className="feature-icon-box">
                <WifiOff size={24} />
              </div>
              <h3 className="feature-heading">{t('featOfflineTitle')}</h3>
              <p className="feature-body">
                {t('featOfflineDesc')}
              </p>
            </div>

            <div className="feature-card-clean">
              <div className="feature-icon-box">
                <Hospital size={24} />
              </div>
              <h3 className="feature-heading">{t('featConnectedTitle')}</h3>
              <p className="feature-body">
                {t('featConnectedDesc')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. CLINICAL PATHWAY (5-STEP CONTINUUM OF CARE) */}
      <section className="landing-section bg-white border-t border-b border-slate-200" id="pathway">
        <div className="container">
          <div className="section-header-center">
            <span className="section-kicker">{t('pathwayKicker')}</span>
            <h2 className="section-title">{t('pathwayTitle')}</h2>
            <p className="section-desc">
              {t('pathwayDesc')}
            </p>
          </div>

          <div className="pathway-grid-5">
            <div className="pathway-node-card">
              <div className="pathway-node-number">1</div>
              <h4 className="pathway-node-title">{t('step1Title')}</h4>
              <p className="pathway-node-desc">{t('step1Desc')}</p>
            </div>

            <div className="pathway-node-card">
              <div className="pathway-node-number">2</div>
              <h4 className="pathway-node-title">{t('step2Title')}</h4>
              <p className="pathway-node-desc">{t('step2Desc')}</p>
            </div>

            <div className="pathway-node-card">
              <div className="pathway-node-number">3</div>
              <h4 className="pathway-node-title">{t('step3Title')}</h4>
              <p className="pathway-node-desc">{t('step3Desc')}</p>
            </div>

            <div className="pathway-node-card">
              <div className="pathway-node-number">4</div>
              <h4 className="pathway-node-title">{t('step4Title')}</h4>
              <p className="pathway-node-desc">{t('step4Desc')}</p>
            </div>

            <div className="pathway-node-card">
              <div className="pathway-node-number">5</div>
              <h4 className="pathway-node-title">{t('step5Title')}</h4>
              <p className="pathway-node-desc">{t('step5Desc')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. ROLE SOLUTIONS SECTION */}
      <section className="landing-section" id="roles">
        <div className="container">
          <div className="section-header-center">
            <span className="section-kicker">{t('rolesKicker')}</span>
            <h2 className="section-title">{t('rolesTitle')}</h2>
            <p className="section-desc">
              {t('rolesDesc')}
            </p>
          </div>

          <div className="roles-grid-5">
            {/* CHW Card */}
            <div className="role-solution-card">
              <div>
                <div className="feature-icon-box mb-3">
                  <Users size={20} />
                </div>
                <h4 className="font-bold text-slate-900 text-sm">{t('roleCHW')}</h4>
                <p className="text-xs text-slate-600 mt-2">
                  {t('roleChwDesc')}
                </p>
              </div>
              <button className="btn btn-secondary text-xs mt-4 w-full" onClick={() => handleOpenAuth('chw')}>
                {t('signInAsChw')} <ArrowRight size={14} />
              </button>
            </div>

            {/* Doctor Card */}
            <div className="role-solution-card">
              <div>
                <div className="feature-icon-box mb-3">
                  <Stethoscope size={20} />
                </div>
                <h4 className="font-bold text-slate-900 text-sm">{t('roleDoctor')}</h4>
                <p className="text-xs text-slate-600 mt-2">
                  {t('roleDoctorDesc')}
                </p>
              </div>
              <button className="btn btn-secondary text-xs mt-4 w-full" onClick={() => handleOpenAuth('doctor')}>
                {t('signInAsDoctor')} <ArrowRight size={14} />
              </button>
            </div>

            {/* Patient Card */}
            <div className="role-solution-card">
              <div>
                <div className="feature-icon-box mb-3">
                  <Heart size={20} />
                </div>
                <h4 className="font-bold text-slate-900 text-sm">{t('rolePatient')}</h4>
                <p className="text-xs text-slate-600 mt-2">
                  {t('rolePatientDesc')}
                </p>
              </div>
              <button className="btn btn-secondary text-xs mt-4 w-full" onClick={() => handleOpenAuth('patient')}>
                {t('signInAsPatient')} <ArrowRight size={14} />
              </button>
            </div>

            {/* Supervisor Card */}
            <div className="role-solution-card">
              <div>
                <div className="feature-icon-box mb-3">
                  <UserCheck size={20} />
                </div>
                <h4 className="font-bold text-slate-900 text-sm">{t('roleSupervisor')}</h4>
                <p className="text-xs text-slate-600 mt-2">
                  {t('roleSupervisorDesc')}
                </p>
              </div>
              <button className="btn btn-secondary text-xs mt-4 w-full" onClick={() => handleOpenAuth('supervisor')}>
                {t('signInAsSupervisor')} <ArrowRight size={14} />
              </button>
            </div>

            {/* Admin Card */}
            <div className="role-solution-card">
              <div>
                <div className="feature-icon-box mb-3">
                  <Database size={20} />
                </div>
                <h4 className="font-bold text-slate-900 text-sm">{t('roleAdmin')}</h4>
                <p className="text-xs text-slate-600 mt-2">
                  {t('roleAdminDesc')}
                </p>
              </div>
              <button className="btn btn-secondary text-xs mt-4 w-full" onClick={() => handleOpenAuth('admin')}>
                {t('signInAsAdmin')} <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 7. MEDICAL CDSS TRUST NOTICE */}
      <section className="container pb-12">
        <div className="trust-disclaimer-card">
          <ShieldCheck size={28} className="text-sky-700 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700 space-y-1">
            <strong className="text-slate-900 text-sm block">{t('cdssNoticeTitle')}</strong>
            <p>
              {t('cdssNoticeBody')}
            </p>
            <p className="text-2xs text-slate-500">
              {t('cdssAdvisoryNote')}
            </p>
          </div>
        </div>
      </section>

      </main>

      {/* 8. FOOTER */}
      <footer className="landing-footer">
        <div className="container flex justify-between items-center flex-wrap gap-4">
          <div>
            <strong>{t('appTitle')}</strong> • {t('appSubtitle')}
          </div>
          <div className="text-2xs text-slate-400">
            {t('landingFooterSub')}
          </div>
        </div>
      </footer>
    </div>
  );
}
