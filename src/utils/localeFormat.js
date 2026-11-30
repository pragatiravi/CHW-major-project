const INTL_LOCALES = {
  en: 'en-IN',
  hi: 'hi-IN',
  kn: 'kn-IN',
  mr: 'mr-IN'
};

export function getIntlLocale(lang = 'en') {
  return INTL_LOCALES[lang] || 'en-IN';
}

export function formatLocalizedNumber(value, lang = 'en', options = {}) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return new Intl.NumberFormat(getIntlLocale(lang), options).format(Number(value));
}

export function formatLocalizedDate(dateInput, lang = 'en', options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!dateInput) return '—';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat(getIntlLocale(lang), options).format(d);
}

export function formatLocalizedTime(dateInput, lang = 'en') {
  if (!dateInput) return '';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat(getIntlLocale(lang), { hour: '2-digit', minute: '2-digit' }).format(d);
}
