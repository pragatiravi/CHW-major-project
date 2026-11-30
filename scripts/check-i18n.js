/* global process */
import fs from 'node:fs';
import path from 'node:path';
import en from '../src/utils/translations/en.js';
import kn from '../src/utils/translations/kn.js';
import hi from '../src/utils/translations/hi.js';
import mr from '../src/utils/translations/mr.js';

console.log('🔍 Running Automated i18n, Parity & Hardcoded-String Check...\n');

const dicts = { en, kn, hi, mr };
const enKeys = Object.keys(en);
let hasError = false;

// Brand names, medical units, and acronyms intentionally kept identical across languages
const ALLOWED_IDENTICAL_VALUES = new Set(['ASHA', 'ANM', 'PHC', 'CHC', '108', 'mmHg', 'mg/dL', 'kg/m²', 'BMI', 'FHIR', 'HL7 FHIR R4', 'FHIR R4 JSON', 'CDSS', 'LOINC']);

console.log(`Found ${enKeys.length} master translation keys in English.`);

// 1. Verify 100% Key Parity
['kn', 'hi', 'mr'].forEach(lang => {
  const targetKeys = Object.keys(dicts[lang]);
  const missing = enKeys.filter(k => !(k in dicts[lang]));
  const extra = targetKeys.filter(k => !(k in en));

  if (missing.length > 0) {
    console.error(`❌ [${lang}] Missing ${missing.length} keys: ${missing.join(', ')}`);
    hasError = true;
  }
  if (extra.length > 0) {
    console.warn(`⚠️ [${lang}] Has ${extra.length} extra keys not in en: ${extra.join(', ')}`);
  }

  enKeys.forEach(k => {
    const val = dicts[lang][k];
    if (!val || typeof val !== 'string' || val.trim().length === 0) {
      console.error(`❌ [${lang}] Key "${k}" has empty or invalid value.`);
      hasError = true;
    } else if (/\?\?\?/.test(val)) {
      console.error(`❌ [${lang}] Key "${k}" contains corrupted "???" characters.`);
      hasError = true;
    }
  });
});

// 2. Verify Distinct Translations
['kn', 'hi', 'mr'].forEach(lang => {
  const identical = enKeys.filter(k => dicts[lang][k] === en[k] && !ALLOWED_IDENTICAL_VALUES.has(en[k]));
  if (identical.length > 0) {
    console.error(`❌ [${lang}] Keys are identical to English: ${identical.join(', ')}`);
    hasError = true;
  }
});

// 3. Scan src/ for hardcoded user-visible JSX strings, UI attributes, and toast/alert strings
function walkSrc(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'translations' || entry.name === 'node_modules' || entry.name === 'data') continue;
      results.push(...walkSrc(full));
    } else if ((entry.name.endsWith('.jsx') || entry.name.endsWith('.js')) && !entry.name.endsWith('.test.js')) {
      results.push(full);
    }
  }
  return results;
}

const allowedLiteralText = new Set([
  '108', 'mmHg', 'mg/dL', 'kg/m²', 'bpm', 'ASHA', 'ANM', 'PHC', 'CHC', 'CDSS', 'LOINC', 'FHIR', 'HL7 FHIR', 'HL7 FHIR R4',
  'EN', 'HI', 'KN', 'MR', 'SMS', 'CSV', 'PDF', 'PWA', 'WHO', 'ADA', 'AHA', 'ICMR', 'NP-NCD', 'ID', 'Priya Sharma'
]);

const hardcodedFindings = [];
for (const file of walkSrc('src')) {
  const code = fs.readFileSync(file, 'utf8');
  const lines = code.split('\n');
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;

    // JSX text between > and <
    const jsxMatches = line.match(/>([^<>{}\n]*[A-Za-z]{2,}[^<>{}\n]*)</g) || [];
    for (const m of jsxMatches) {
      const inner = m.slice(1, -1).trim();
      if (!inner || allowedLiteralText.has(inner) || /^[0-9\s.,:/+\-%()×✕✓✗•|—–-]+$/.test(inner)) continue;
      if (inner.includes('=>') || inner.includes('&&') || inner.includes('||') || inner.includes('===') || inner.includes('!==')) continue;
      hardcodedFindings.push(`${file.replace(/\\/g, '/')}:${idx + 1} [JSX] "${inner.slice(0, 60)}"`);
    }

    // UI attributes with hardcoded English strings
    const attrMatches = line.match(/\b(?:placeholder|aria-label|title|alt)=["']([^"']*[A-Za-z]{2,}[^"']*)["']/g) || [];
    for (const m of attrMatches) {
      hardcodedFindings.push(`${file.replace(/\\/g, '/')}:${idx + 1} [ATTR] ${m.slice(0, 70)}`);
    }

    // Toast / alert / confirm with hardcoded literal string
    const toastMatches = line.match(/\b(?:toastSuccess|toastError|toastWarning|toastInfo|alert|confirm)\(\s*["'`]([^"'`]*[A-Za-z]{2,}[^"'`]*)["'`]/g) || [];
    for (const m of toastMatches) {
      hardcodedFindings.push(`${file.replace(/\\/g, '/')}:${idx + 1} [TOAST/ALERT] ${m.slice(0, 70)}`);
    }
  });
}

if (hardcodedFindings.length > 0) {
  console.error(`\n❌ Found ${hardcodedFindings.length} hardcoded user-visible string(s) in src/:`);
  hardcodedFindings.slice(0, 40).forEach(f => console.error(`   ${f}`));
  if (hardcodedFindings.length > 40) {
    console.error(`   ... and ${hardcodedFindings.length - 40} more.`);
  }
  if (process.argv.includes('--strict')) {
    hasError = true;
  }
} else {
  console.log('✅ Zero hardcoded user-visible JSX/attribute/toast strings found in src/.');
}

if (hasError) {
  console.error('\n❌ i18n check FAILED.');
  process.exit(1);
} else {
  console.log('✅ 100% translation key parity verified across English, Kannada, Hindi, and Marathi.\n');
  process.exit(0);
}
