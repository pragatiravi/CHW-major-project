import { useState, useEffect } from 'react';
import { Mic, Loader2 } from 'lucide-react';
import { startVoiceRecognition, stopVoiceRecognition, isSpeechRecognitionSupported } from '../../lib/speech/speechRecognition';
import { useLanguage } from './LanguageContext';
import { useToast } from './ToastContainer';

export default function VoiceInputButton({
  onTranscript,
  title = 'Voice Input',
  className = '',
  size = 14
}) {
  const { language, t } = useLanguage();
  const { toastInfo, toastError } = useToast();
  const [isListening, setIsListening] = useState(false);
  const [supported] = useState(() => isSpeechRecognitionSupported());

  useEffect(() => {
    return () => {
      stopVoiceRecognition();
    };
  }, []);

  const handleToggleListening = () => {
    if (!supported) {
      toastError(t('voiceUnsupported') || t('voiceInput'));
      return;
    }

    if (isListening) {
      stopVoiceRecognition();
      setIsListening(false);
      return;
    }

    setIsListening(true);
    toastInfo(t('listeningVoice'));

    startVoiceRecognition({
      lang: language,
      onResult: ({ transcript, parsedNumbers }) => {
        setIsListening(false);
        if (onTranscript) {
          onTranscript(transcript, parsedNumbers);
        }
      },
      onError: (err) => {
        setIsListening(false);
        console.warn('Voice input error:', err);
      },
      onEnd: () => {
        setIsListening(false);
      }
    });
  };

  if (!supported) return null;

  return (
    <button
      type="button"
      onClick={handleToggleListening}
      className={`btn-icon-xs transition-all ${
        isListening 
          ? 'bg-rose-500 text-white animate-pulse shadow-md border-rose-600' 
          : 'bg-slate-100 text-slate-700 hover:bg-sky-50 hover:text-sky-700'
      } ${className}`}
      title={isListening ? t('stopSpeech') : `${title || t('voiceInput')} (${language.toUpperCase()})`}
      aria-label={isListening ? t('stopSpeech') : (title || t('voiceInput'))}
    >
      {isListening ? <Loader2 size={size} className="animate-spin" /> : <Mic size={size} />}
    </button>
  );
}
