import { test } from '@playwright/test';

const widths = [360, 390, 768, 1280];
const languages = ['en', 'hi', 'kn', 'mr'];
const themes = ['light', 'dark'];
const roleViews = [
  ['chw', 'home'],
  ['doctor', 'triage'],
  ['patient', 'overview'],
  ['supervisor', 'overview'],
  ['admin', 'overview'],
];

const ALLOWED_ENGLISH_TOKENS = new Set([
  'CHW', 'ASHA', 'ANM', 'PHC', 'CHC', 'CDSS', 'FHIR', 'HL7', 'LOINC', 'JSON', 'PDF', 'CSV',
  'mmHg', 'mg/dL', 'kg/m²', 'BMI', 'BP', 'EN', 'HI', 'KN', 'MR', 'OK', 'ID', 'AI', 'UI',
  'WHO', 'ADA', 'AHA', 'ICMR', 'NP-NCD', 'SMS', 'PWA', 'OTP', 'Email', 'km', 'ms',
  'Sunita', 'Patil', 'Ramesh', 'Kumar', 'Kavita', 'Devi',
  'District', 'Memorial', 'Community', 'Hospital', 'Cardiology', 'Endocrinology',
  'Emergency', 'Trauma', 'General', 'Medicine', 'Rural', 'Apex', 'Health', 'Center',
  'Primary', 'Care', 'Diabetes', 'Clinic', 'Maternal', 'Tertiary', 'Specialty',
  'Interventional', 'Cardiothoracic', 'ICU', 'via', 'Central', 'Bypass'
]);

async function checkMetrics(page, { name, width, theme, language, violations }) {
  const metrics = await page.evaluate(() => {
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    };
    const targets = [...document.querySelectorAll('button, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea, [role=button]')]
      .filter(visible)
      .map((el) => ({ name: (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 60), width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height }));
    const header = document.querySelector('.shell-topbar');
    const topbarOverlap = header ? [...header.children].filter(visible).map((el) => ({ left: el.getBoundingClientRect().left, right: el.getBoundingClientRect().right, name: el.className.baseVal || el.className })).sort((a, b) => a.left - b.left).some((el, i, arr) => i > 0 && el.left < arr[i - 1].right - 2) : false;
    const clipped = [...document.querySelectorAll('button, h1, h2, h3, label, .shell-user-name, .shell-user-role')]
      .filter(visible)
      .filter((el) => el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).textOverflow !== 'ellipsis')
      .map((el) => (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 50));
    const visibleText = (document.body.innerText || '').slice(0, 8000);
    return { innerWidth, scrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth, targets, topbarOverlap, clipped, visibleText };
  });
  if (metrics.scrollWidth > width || metrics.bodyScrollWidth > width) violations.push(`${name} ${width}px ${theme}/${language}: horizontal overflow ${metrics.scrollWidth}/${metrics.bodyScrollWidth}`);
  if (metrics.topbarOverlap) violations.push(`${name} ${width}px ${theme}/${language}: top bar children overlap`);
  const smallTargets = metrics.targets.filter((target) => target.width < 48 || target.height < 48);
  if (smallTargets.length) violations.push(`${name} ${width}px ${theme}/${language}: tap targets below 48px: ${JSON.stringify(smallTargets.slice(0, 5))}`);
  if (metrics.clipped.length) violations.push(`${name} ${width}px ${theme}/${language}: clipped text: ${metrics.clipped.slice(0, 5).join(' | ')}`);
  if (language !== 'en') {
    const englishPhrases = (metrics.visibleText.match(/\b[A-Za-z]{3,}(?:\s+[A-Za-z]{3,}){2,}\b/g) || [])
      .filter((phrase) => phrase.split(/\s+/).some((w) => !ALLOWED_ENGLISH_TOKENS.has(w) && !/@/.test(w)));
    if (englishPhrases.length) {
      violations.push(`${name} ${width}px ${theme}/${language}: leaked English text: ${englishPhrases.slice(0, 3).join(' | ')}`);
    }
  }
}

test('responsive visual and accessibility matrix', async ({ browser }, testInfo) => {
  const violations = [];
  const surface = async ({ name, width, theme, language, role, section, map }) => {
    console.log(`UI ${name} ${width} ${theme} ${language}`);
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    page.setDefaultNavigationTimeout(20_000);
    await page.route('https://**/*', (route) => route.abort());
    if (role) {
      await page.addInitScript(({ user, themeName, languageCode }) => {
        localStorage.setItem('chw_app_theme', themeName);
        localStorage.setItem('chw_app_language', languageCode);
        sessionStorage.setItem('chw_auth_session', JSON.stringify(user));
      }, {
        user: { id: `ui-${role}`, name: `UI ${role}`, email: `${role}@example.test`, role, status: 'approved', source: 'local_demo' },
        themeName: theme,
        languageCode: language,
      });
    } else {
      await page.addInitScript(({ themeName, languageCode }) => {
        localStorage.setItem('chw_app_theme', themeName);
        localStorage.setItem('chw_app_language', languageCode);
      }, { themeName: theme, languageCode: language });
    }
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/?section=${section || 'home'}`, { waitUntil: 'commit' });
    await page.locator('#root').waitFor({ state: 'visible' });
    if (role) {
      if (width <= 900) await page.locator('.shell-mobile-menu-btn').click();
      const navIndex = role === 'patient' && section === 'chatbot' ? 2 : 0;
      await page.locator('.sidebar-nav-item').nth(navIndex).click();
      await page.locator('.portal-content-container').waitFor({ state: 'visible' });
    }
    if (name === 'chat') await page.locator('.health-assistant-chat-container').waitFor({ state: 'visible' });
    if (map) {
      await page.locator('.field-tool-card').click();
      await page.locator('.modal-backdrop').waitFor({ state: 'visible' });
    }

    await checkMetrics(page, { name, width, theme, language, violations });

    await page.screenshot({ path: `artifacts/ui/${name}/${width}-${theme}-${language}.png`, fullPage: false, animations: 'disabled', timeout: 30_000 });
    await context.close();
  };

  for (const width of widths) for (const theme of themes) for (const language of languages) {
    await surface({ name: 'landing', width, theme, language });

    const authContext = await browser.newContext({ viewport: { width, height: 900 } });
    const authPage = await authContext.newPage();
    authPage.setDefaultTimeout(20_000);
    authPage.setDefaultNavigationTimeout(20_000);
    await authPage.route('https://**/*', (route) => route.abort());
    await authPage.addInitScript(({ themeName, languageCode }) => {
      localStorage.setItem('chw_app_theme', themeName);
      localStorage.setItem('chw_app_language', languageCode);
    }, { themeName: theme, languageCode: language });
    await authPage.goto('/', { waitUntil: 'commit' });
    await authPage.locator('.landing-nav-cta button.btn-primary').click();
    await authPage.locator('.signin-form-card').waitFor({ state: 'visible' });
    await checkMetrics(authPage, { name: 'auth', width, theme, language, violations });
    await authPage.screenshot({ path: `artifacts/ui/auth/${width}-${theme}-${language}.png`, fullPage: false, animations: 'disabled', timeout: 30_000 });
    await authContext.close();

    for (const [role, section] of roleViews) {
      await surface({ name: `portal-${role}`, width, theme, language, role, section });
    }
    await surface({ name: 'chat', width, theme, language, role: 'patient', section: 'chatbot' });
    await surface({ name: 'maps', width, theme, language, role: 'chw', section: 'home', map: true });
  }

  await testInfo.attach('responsive-matrix-violations', { body: JSON.stringify(violations, null, 2), contentType: 'application/json' });
  if (violations.length) throw new Error(`Responsive UI checks found ${violations.length} issue(s):\n${violations.slice(0, 80).join('\n')}`);
});
