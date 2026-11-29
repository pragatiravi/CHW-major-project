import { describe, it, expect } from 'vitest';
import { detectClinicalRedFlag, RED_FLAG_CATEGORIES } from './redFlagDetector';
import { logChatInteraction } from './chatLogger';

describe('Deterministic Clinical Red-Flag Detector', () => {
  it('detects emergency cardiac red flags in English', () => {
    const result = detectClinicalRedFlag('Patient has severe crushing chest pain and left arm numbness', 'en');
    expect(result.isRedFlag).toBe(true);
    expect(result.category).toBe(RED_FLAG_CATEGORIES.CARDIAC);
    expect(result.alert.callBtn).toContain('108');
  });

  it('detects emergency cardiac red flags in Kannada', () => {
    const result = detectClinicalRedFlag('ರೋಗಿಗೆ ತೀವ್ರ ಎದೆ ನೋವು ಮತ್ತು ಎದೆ ಭಾರ ಕಾಣಿಸಿಕೊಂಡಿದೆ', 'kn');
    expect(result.isRedFlag).toBe(true);
    expect(result.category).toBe(RED_FLAG_CATEGORIES.CARDIAC);
    expect(result.alert.title).toContain('ತುರ್ತು');
    expect(result.alert.callBtn).toContain('108');
  });

  it('detects emergency cardiac red flags in Hindi', () => {
    const result = detectClinicalRedFlag('मरीज को सीने में तेज दर्द हो रहा है और भारीपन लग रहा है', 'hi');
    expect(result.isRedFlag).toBe(true);
    expect(result.category).toBe(RED_FLAG_CATEGORIES.CARDIAC);
    expect(result.alert.title).toContain('आपातकालीन');
    expect(result.alert.callBtn).toContain('108');
  });

  it('detects emergency cardiac red flags in Marathi', () => {
    const result = detectClinicalRedFlag('रुग्णाच्या छातीत दुखणे आणि असह्य वेदना सुरू आहेत', 'mr');
    expect(result.isRedFlag).toBe(true);
    expect(result.category).toBe(RED_FLAG_CATEGORIES.CARDIAC);
    expect(result.alert.title).toContain('आणीबाणी');
    expect(result.alert.callBtn).toContain('108');
  });

  it('detects respiratory red flags in all languages', () => {
    expect(detectClinicalRedFlag('The patient cannot breathe and is gasping', 'en').isRedFlag).toBe(true);
    expect(detectClinicalRedFlag('ಉಸಿರಾಟದ ತೊಂದರೆ ತುಂಬಾ ಜಾಸ್ತಿಯಾಗಿದೆ', 'kn').isRedFlag).toBe(true);
    expect(detectClinicalRedFlag('सांस फूलना और दम घुट रहा है', 'hi').isRedFlag).toBe(true);
    expect(detectClinicalRedFlag('श्वास घेण्यास त्रास होत आहे', 'mr').isRedFlag).toBe(true);
  });

  it('detects stroke / paralysis red flags in English, Kannada, Hindi, and Marathi', () => {
    expect(detectClinicalRedFlag('Sudden face drooping and arm weakness', 'en').isRedFlag).toBe(true);
    expect(detectClinicalRedFlag('ಮುಖ ವಕ್ರವಾಗಿದೆ ಮತ್ತು ಮಾತು ತೊದಲುತ್ತಿದೆ', 'kn').isRedFlag).toBe(true);
    expect(detectClinicalRedFlag('अचानक लकवा मार गया और चेहरा टेढ़ा हो गया', 'hi').isRedFlag).toBe(true);
    expect(detectClinicalRedFlag('तोंड वाकडे झाले आणि अर्धांगवायूची लक्षणे आहेत', 'mr').isRedFlag).toBe(true);
  });

  it('detects numerical hypertensive crisis in vitals input', () => {
    const result = detectClinicalRedFlag('Blood pressure reading is 210/125 mmHg', 'en');
    expect(result.isRedFlag).toBe(true);
    expect(result.category).toBe(RED_FLAG_CATEGORIES.CRITICAL_VITALS);
  });

  // --- PREGNANCY DANGER SIGNS ---
  it('detects pregnancy danger signs — English', () => {
    const r1 = detectClinicalRedFlag('Pregnant patient has BP 150/95 and severe headache', 'en');
    expect(r1.isRedFlag).toBe(true);
    expect(r1.category).toBe(RED_FLAG_CATEGORIES.PREGNANCY_DANGER);
    expect(r1.alert.callBtn).toContain('108');

    const r2 = detectClinicalRedFlag('Patient has preeclampsia signs with blurred vision and swelling', 'en');
    expect(r2.isRedFlag).toBe(true);
    expect(r2.category).toBe(RED_FLAG_CATEGORIES.PREGNANCY_DANGER);

    const r3 = detectClinicalRedFlag('Reduced fetal movement in pregnant patient at 36 weeks', 'en');
    expect(r3.isRedFlag).toBe(true);
    expect(r3.category).toBe(RED_FLAG_CATEGORIES.PREGNANCY_DANGER);
  });

  it('detects pregnancy danger signs — Hindi', () => {
    const r = detectClinicalRedFlag('गर्भवती महिला का बीपी 160/100 है और उसे तेज सिरदर्द हो रहा है', 'hi');
    expect(r.isRedFlag).toBe(true);
    expect(r.category).toBe(RED_FLAG_CATEGORIES.PREGNANCY_DANGER);
  });

  it('detects pregnancy danger signs — Kannada', () => {
    const r = detectClinicalRedFlag('ಗರ್ಭಿಣಿ ಮಹಿಳೆಗೆ ರಕ್ತದೊತ್ತಡ 150/95 ಮತ್ತು ತಲೆನೋವು ಇದೆ', 'kn');
    expect(r.isRedFlag).toBe(true);
    expect(r.category).toBe(RED_FLAG_CATEGORIES.PREGNANCY_DANGER);
  });

  it('detects pregnancy danger signs — Marathi', () => {
    const r = detectClinicalRedFlag('गरोदर बाईचा रक्तदाब 155/95 आहे आणि डोकेदुखी व सूज आहे', 'mr');
    expect(r.isRedFlag).toBe(true);
    expect(r.category).toBe(RED_FLAG_CATEGORIES.PREGNANCY_DANGER);
  });

  it('pregnancy red-flag uses pregnancy-specific message (not generic)', () => {
    const r = detectClinicalRedFlag('Pregnant patient with high blood pressure 155/100 and blurred vision', 'en');
    expect(r.isRedFlag).toBe(true);
    expect(r.category).toBe(RED_FLAG_CATEGORIES.PREGNANCY_DANGER);
    // Pregnancy alert should mention pre-eclampsia
    expect(r.alert.title).toContain('PREGNANCY');
  });

  it('does NOT trigger red flags on routine, non-emergency queries', () => {
    expect(detectClinicalRedFlag('What is the normal blood sugar level for an adult?', 'en').isRedFlag).toBe(false);
    expect(detectClinicalRedFlag('ಮಧುಮೇಹ ನಿಯಂತ್ರಣಕ್ಕೆ ಸಿರಿಧಾನ್ಯ ಊಟ ಹೇಗಿರಬೇಕು?', 'kn').isRedFlag).toBe(false);
    expect(detectClinicalRedFlag('हाई बीपी में नमक कितना खाना चाहिए?', 'hi').isRedFlag).toBe(false);
    expect(detectClinicalRedFlag('मधुमेहासाठी नाचणीची भाकरी कशी आहे?', 'mr').isRedFlag).toBe(false);
    // Pregnancy question without danger signs should NOT trigger
    expect(detectClinicalRedFlag('What diet should a pregnant woman follow?', 'en').isRedFlag).toBe(false);
  });
});

describe('Chat Interaction Logging with Consent', () => {
  it('strictly withholds logging when consent is false', async () => {
    const result = await logChatInteraction({
      userId: 'test-user',
      language: 'en',
      mode: 'offline',
      userMessage: 'What is normal BP?',
      botResponse: 'Below 120/80 mmHg',
      consentGiven: false
    });

    expect(result.logged).toBe(false);
    expect(result.reason).toBe('consent_withheld');
  });

  it('attempts to log interaction when consent is true', async () => {
    const result = await logChatInteraction({
      userId: 'test-user',
      language: 'en',
      mode: 'offline',
      userMessage: 'What is normal BP?',
      botResponse: 'Below 120/80 mmHg',
      consentGiven: true
    });

    expect(result.logged).toBe(true);
  });
});
