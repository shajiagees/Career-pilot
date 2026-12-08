import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

export function useVoiceAssistant() {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechLang, setSpeechLang] = useState<'en-IN' | 'ta-IN'>('en-IN');
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<any>(null);

  const isSttSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const isTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (isTtsSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isTtsSupported]);

  const startListening = useCallback(
    (onFinalTranscript: (text: string) => void) => {
      setVoiceError(null);
      if (!isSttSupported) {
        setVoiceError(
          'Speech recognition is not supported in this browser. Type your command below.'
        );
        return;
      }

      const SpeechRec =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRec();
      recognition.lang = speechLang;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setTranscript('');
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let combined = '';
        let finalChunk = '';
        for (let i = 0; i < event.results.length; i++) {
          const text = event.results[i][0]?.transcript || '';
          combined += text;
          if (event.results[i].isFinal) {
            finalChunk += text;
          }
        }
        setTranscript(combined.trim());
        if (finalChunk.trim()) {
          onFinalTranscript(finalChunk.trim());
        }
      };

      recognition.onerror = (ev: any) => {
        setVoiceError(
          ev?.error === 'not-allowed'
            ? 'Microphone permission denied. Enable mic access in browser settings.'
            : `Voice input error: ${ev?.error || 'unknown'}`
        );
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    },
    [isSttSupported, speechLang]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  const speakText = useCallback(
    (text: string, lang: 'en' | 'ta' = 'en') => {
      if (!isTtsSupported || !text.trim()) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === 'ta' ? 'ta-IN' : 'en-IN';
      utterance.rate = 1.0;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [isTtsSupported]
  );

  const stopSpeaking = useCallback(() => {
    if (isTtsSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [isTtsSupported]);

  return {
    isListening,
    isSpeaking,
    speechLang,
    setSpeechLang,
    transcript,
    voiceError,
    isSttSupported,
    isTtsSupported,
    startListening,
    stopListening,
    speakText,
    stopSpeaking,
  };
}
