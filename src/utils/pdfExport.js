/**
 * PDF & CSV Export Utilities for CHW Healthcare Platform
 */

export function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Downloads data as a formatted CSV file
 * @param {Array} data - Array of objects
 * @param {string} filename - Output file name
 */
export function exportToCSV(data, filename = 'report.csv') {
  if (!data || !data.length) return;

  const headers = Object.keys(data[0]);
  const csvRows = [];

  csvRows.push(headers.join(','));

  for (const row of data) {
    const values = headers.map(header => {
      const val = row[header];
      const escaped = ('' + (val ?? '')).replace(/"/g, '\\"');
      return `"${escaped}"`;
    });
    csvRows.push(values.join(','));
  }

  const csvString = csvRows.join('\n');
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

import { formatLocalizedDate } from './localeFormat';

/**
 * Triggers clean printable PDF view for healthcare reports
 * @param {string} title - Report title
 * @param {string} htmlContent - HTML formatted content to print
 * @param {Function} [t] - Optional translation function
 * @param {string} [language] - Optional language code
 */
export function printPDFReport(title, htmlContent, t, language = 'en') {
  const printWindow = window.open('', '_blank', 'width=900,height=800');
  if (!printWindow) return;
  const safeTitle = escapeHTML(title);
  const tr = typeof t === 'function' ? t : (k) => k;
  const platformTagline = typeof t === 'function' ? tr('pdfPlatformTagline') : 'Guideline-Informed Community Health Platform';
  const dateLabel = typeof t === 'function' ? tr('pdfDateLabel') : 'Date';
  const confidentialLabel = typeof t === 'function' ? tr('pdfConfidentialLabel') : 'Confidential Medical Document';
  const footerText = typeof t === 'function' ? tr('pdfFooterText') : 'Generated automatically by CHW Healthcare Platform. Approved for official clinical & administrative use.';

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="${escapeHTML(language)}">
      <head>
        <title>${safeTitle}</title>
        <style>
          body { font-family: 'Segoe UI', 'Noto Sans Devanagari', 'Noto Sans Kannada', Tahoma, Geneva, Verdana, sans-serif; padding: 24px; color: #1e293b; }
          .header { display: flex; justify-content: space-between; border-bottom: 2px solid #2563eb; padding-bottom: 12px; margin-bottom: 20px; }
          .title { font-size: 24px; font-weight: bold; color: #1e40af; }
          .meta { font-size: 13px; color: #64748b; }
          table { width: 100%; border-collapse: collapse; margin-top: 16px; }
          th { background: #f1f5f9; text-align: left; padding: 8px; border: 1px solid #cbd5e1; font-size: 13px; }
          td { padding: 8px; border: 1px solid #cbd5e1; font-size: 12px; }
          .badge { padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; }
          .badge-critical { background: #fee2e2; color: #991b1b; }
          .badge-high { background: #ffedd5; color: #9a3412; }
          .badge-moderate { background: #fef9c3; color: #854d0e; }
          .badge-low { background: #dcfce7; color: #166534; }
          .footer { margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: 11px; color: #94a3b8; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <div class="title">${safeTitle}</div>
            <div class="meta">${escapeHTML(platformTagline)} | ${escapeHTML(dateLabel)}: ${escapeHTML(formatLocalizedDate(new Date(), language))}</div>
          </div>
          <div>
            <strong>${escapeHTML(confidentialLabel)}</strong>
          </div>
        </div>
        ${htmlContent}
        <div class="footer">${escapeHTML(footerText)}</div>
        <script>
          setTimeout(() => {
            window.print();
          }, 500);
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
}

/**
 * Generates printable PDF Health Passport for individual patient
 * @param {Object} patient - Patient record
 * @param {Function} [t] - Optional translation function
 * @param {string} [language] - Optional language code
 */
export function exportPatientSummaryPDF(patient, t, language = 'en') {
  if (!patient) return;
  const safe = (value) => escapeHTML(value);
  const tr = typeof t === 'function' ? t : null;
  const lbl = (key, fallback) => (tr ? tr(key) : fallback);

  const html = `
    <div style="padding: 10px;">
      <h3 style="color: #0284c7;">${safe(lbl('pdfClinicalProfile', 'Clinical Profile'))}: ${safe(patient.name)} (${safe(lbl('pdIdPrefix', 'ID'))}: ${safe(patient.id)})</h3>
      <p><strong>${safe(lbl('pdfDemographics', 'Demographics'))}:</strong> ${safe(patient.age)} ${safe(lbl('yrsLabel', 'Yrs'))} | ${safe(patient.gender)} | ${safe(patient.village || patient.address || lbl('pdfCommunitySector', 'Community Sector'))}</p>
      <p><strong>${safe(lbl('pdContactLabel', 'Contact'))}:</strong> ${safe(patient.phone || lbl('pdfNotRecorded', 'Not recorded'))}</p>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 12px 0;"/>
      <h4 style="color: #1e3a8a;">${safe(lbl('pdfLatestVitals', 'Latest Clinical Vitals & Risk Score'))}</h4>
      <table>
        <tr>
          <th>${safe(lbl('pdfVitalMetric', 'Vital Metric'))}</th>
          <th>${safe(lbl('pdfMeasuredValue', 'Measured Value'))}</th>
          <th>${safe(lbl('pdfClinicalStatus', 'Clinical Status'))}</th>
        </tr>
        <tr>
          <td>${safe(lbl('pdBloodPressure', 'Blood Pressure'))}</td>
          <td>${safe(patient.systolic)}/${safe(patient.diastolic)} mmHg</td>
          <td><span class="badge badge-warning">${safe(patient.evaluation?.hypertension?.category || lbl('pdfNotAssessed', 'Not assessed'))}</span></td>
        </tr>
        <tr>
          <td>${safe(lbl('pdBloodSugar', 'Blood Glucose'))} (${safe(patient.glucoseType || lbl('pdfNotRecorded', 'not recorded'))})</td>
          <td>${safe(patient.glucose)} mg/dL</td>
          <td><span class="badge badge-high">${safe(patient.evaluation?.diabetes?.category || lbl('pdfNotAssessed', 'Not assessed'))}</span></td>
        </tr>
        <tr>
          <td>${safe(lbl('bmiLabel', 'BMI'))}</td>
          <td>${safe(patient.bmi || lbl('pdfNotRecorded', 'Not recorded'))}</td>
          <td><span class="badge badge-low">${safe(lbl('pdfRecorded', 'Recorded'))}</span></td>
        </tr>
      </table>
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 12px 0;"/>
      <h4 style="color: #1e3a8a;">${safe(lbl('pdfPrescribedMeds', 'Prescribed Medications'))}</h4>
      <ul>
        ${(patient.medicines || []).map(m => `<li><strong>${safe(m.name)}</strong> ${safe(m.dosage)} - ${safe(m.frequency)} (${safe(lbl('pdfScheduled', 'Scheduled'))}: ${safe(m.time || m.frequency)})</li>`).join('')}
      </ul>
    </div>
  `;
  printPDFReport(`${lbl('pdfPassportTitle', 'Patient Health Passport')} - ${patient.name || lbl('pdfPatientDefault', 'Patient')}`, html, t, language);
}
