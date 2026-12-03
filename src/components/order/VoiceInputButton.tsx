'use client';

import { useEffect, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

interface VoiceInputButtonProps {
  onTranscript: (spokenText: string) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

export default function VoiceInputButton({
  onTranscript,
}: VoiceInputButtonProps) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    if (win.SpeechRecognition || win.webkitSpeechRecognition) {


      setSupported(true);


      
    }
  }, []);

  if (!supported) return null;

  function handleStartVoice() {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec || listening) return;

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'ar-EG';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        const text = event.results?.[0]?.[0]?.transcript?.trim();
        if (text) {
          onTranscript(text);
        }
      };

      recognition.onerror = () => {
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
      };

      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
    }
  }

  return (
    <button
      type='button'
      onClick={handleStartVoice}
      title='إدخال العنوان بالصوت'
      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
        listening
          ? 'bg-rose-600 text-white animate-pulse'
          : 'bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/30 text-blue-200'
      }`}
    >
      {listening ? (
        <MicOff className='w-3.5 h-3.5' />
      ) : (
        <Mic className='w-3.5 h-3.5' />
      )}
      <span>{listening ? 'Listening...' : 'Voice'}</span>
    </button>
  );
}
