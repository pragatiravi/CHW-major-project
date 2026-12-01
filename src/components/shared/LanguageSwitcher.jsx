import { useState, useRef, useEffect } from 'react';
import { Languages, ChevronDown, Check } from 'lucide-react';
import { useLanguage } from './LanguageContext';

export default function LanguageSwitcher({ variant = 'compact' }) {
  const { language, setLanguage, languages, t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const current = languages.find(l => l.code === language) || languages[0];

  if (variant === 'segmented') {
    return (
      <div
        className="lang-switcher-segmented"
        role="group"
        aria-label={t('selectLanguage')}
      >
        {languages.map(l => (
          <button
            key={l.code}
            type="button"
            onClick={() => setLanguage(l.code)}
            aria-pressed={language === l.code}
            className={`lang-switcher-seg-btn ${language === l.code ? 'is-active' : ''}`}
          >
            {l.native}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="lang-switcher relative inline-block text-left" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={t('selectLanguage')}
        className="lang-switcher-btn"
      >
        <Languages size={15} className="text-sky-600 flex-shrink-0" aria-hidden="true" />
        <span className="font-bold">{current.native}</span>
        <span className="lang-switcher-code">({current.code.toUpperCase()})</span>
        <ChevronDown size={13} className={`lang-switcher-caret ${isOpen ? 'is-open' : ''}`} aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          className="lang-switcher-menu"
          role="listbox"
          aria-label={t('selectLanguage')}
        >
          {languages.map(l => {
            const isSelected = language === l.code;
            return (
              <button
                key={l.code}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  setLanguage(l.code);
                  setIsOpen(false);
                }}
                className={`lang-switcher-option ${isSelected ? 'is-active' : ''}`}
              >
                <div className="lang-switcher-option-labels">
                  <span className="lang-switcher-native">{l.native}</span>
                  <span className="lang-switcher-latin">{l.label}</span>
                </div>
                {isSelected && <Check size={14} className="text-sky-600 flex-shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
