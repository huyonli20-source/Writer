import { useCallback, useEffect, useRef, useState } from 'react';

export const TTS_RATES = [1.2, 1.35, 1.5] as const;

export interface ActiveTtsChunk {
  text: string;
  start: number;
  end: number;
  index: number;
  total: number;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function normalizeForDedupe(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

function mapSttError(code: string): string | null {
  switch (code) {
    case 'network':
      return 'Cần kết nối mạng để đọc chính tả.';
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Chưa cấp quyền micro cho trình duyệt.';
    case 'audio-capture':
      return 'Không tìm thấy micro trên thiết bị.';
    case 'no-speech':
    case 'aborted':
      return null;
    default:
      return 'Không thể nhận diện giọng nói. Thử lại sau.';
  }
}

/**
 * Splits text into readable chunks (<= maxLen chars) at paragraph/sentence boundaries
 * while preserving exact `[start, end)` UTF-16 offsets inside the original string.
 */
function buildTtsChunks(source: string, maxLen = 220): Array<{ text: string; start: number; end: number }> {
  const chunks: Array<{ text: string; start: number; end: number }> = [];
  if (!source) return chunks;

  const paraRx = /[^\n]+/g;
  let pm: RegExpExecArray | null;
  while ((pm = paraRx.exec(source)) !== null) {
    const rawPara = pm[0];
    const leadWs = rawPara.length - rawPara.trimStart().length;
    const trimmed = rawPara.trim();
    if (!trimmed) continue;
    const paraStart = pm.index + leadWs;
    const paraEnd = paraStart + trimmed.length;

    if (trimmed.length <= maxLen) {
      chunks.push({ text: trimmed, start: paraStart, end: paraEnd });
      continue;
    }

    // Split long paragraph by sentences while keeping exact offsets
    const sentRx = /[^.!?…]+(?:[.!?…]+|$)/g;
    let sm: RegExpExecArray | null;
    let bufStart = -1;
    let bufEnd = -1;
    while ((sm = sentRx.exec(trimmed)) !== null) {
      const segRaw = sm[0];
      const segLead = segRaw.length - segRaw.trimStart().length;
      const segTrim = segRaw.trim();
      if (!segTrim) continue;
      const segStart = paraStart + sm.index + segLead;
      const segEnd = segStart + segTrim.length;

      if (bufStart < 0) {
        bufStart = segStart;
        bufEnd = segEnd;
      } else if (segEnd - bufStart <= maxLen) {
        bufEnd = segEnd;
      } else {
        chunks.push({ text: source.slice(bufStart, bufEnd), start: bufStart, end: bufEnd });
        bufStart = segStart;
        bufEnd = segEnd;
      }
    }
    if (bufStart >= 0 && bufEnd > bufStart) {
      chunks.push({ text: source.slice(bufStart, bufEnd), start: bufStart, end: bufEnd });
    }
  }

  return chunks;
}

export interface UseVietnameseSpeechParams {
  chapterId: string;
  onFinalTranscript: (text: string) => void;
}

export function useVietnameseSpeech({ chapterId, onFinalTranscript }: UseVietnameseSpeechParams) {
  const onFinalTranscriptRef = useRef(onFinalTranscript);
  onFinalTranscriptRef.current = onFinalTranscript;

  // --- STT State ---
  const [sttSupported] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [sttError, setSttError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wantListeningRef = useRef(false);
  const restartCountRef = useRef(0);
  const restartTimerRef = useRef<number | null>(null);
  const lastFinalRef = useRef<{ text: string; norm: string; at: number } | null>(null);

  // --- TTS State ---
  const [ttsSpeaking, setTtsSpeaking] = useState(false);
  const [ttsRate, setTtsRateState] = useState<number>(1.2);
  const ttsRateRef = useRef<number>(1.2);
  const [activeTtsChunk, setActiveTtsChunk] = useState<ActiveTtsChunk | null>(null);

  const ttsCancelledRef = useRef(false);
  const viVoiceRef = useRef<SpeechSynthesisVoice | null>(null);

  useEffect(() => {
    ttsRateRef.current = ttsRate;
  }, [ttsRate]);

  const setTtsRate = useCallback((nextRate: number) => {
    ttsRateRef.current = nextRate;
    setTtsRateState(nextRate);
  }, []);

  // Keep Vietnamese voice updated asynchronously (Chrome Android loads voices lazily)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const pickViVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      viVoiceRef.current =
        voices.find((v) => v.lang.toLowerCase().startsWith('vi-vn')) ??
        voices.find((v) => v.lang.toLowerCase().startsWith('vi')) ??
        null;
    };
    pickViVoice();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', pickViVoice);
      return () => synth.removeEventListener('voiceschanged', pickViVoice);
    }
    const prevHandler = synth.onvoiceschanged;
    synth.onvoiceschanged = pickViVoice;
    return () => {
      synth.onvoiceschanged = prevHandler;
    };
  }, []);

  const stopTts = useCallback(() => {
    ttsCancelledRef.current = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTtsSpeaking(false);
    setActiveTtsChunk(null);
  }, []);

  const startTts = useCallback(
    (text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const chunks = buildTtsChunks(text, 220);
      if (chunks.length === 0) return;

      window.speechSynthesis.cancel();
      ttsCancelledRef.current = false;

      if (!viVoiceRef.current) {
        const voices = window.speechSynthesis.getVoices();
        viVoiceRef.current =
          voices.find((v) => v.lang.toLowerCase().startsWith('vi-vn')) ??
          voices.find((v) => v.lang.toLowerCase().startsWith('vi')) ??
          null;
      }

      let idx = 0;
      const speakNext = () => {
        if (ttsCancelledRef.current || idx >= chunks.length) {
          setTtsSpeaking(false);
          setActiveTtsChunk(null);
          return;
        }
        const currentIndex = idx;
        const ch = chunks[currentIndex];
        idx += 1;
        setActiveTtsChunk({
          text: ch.text,
          start: ch.start,
          end: ch.end,
          index: currentIndex,
          total: chunks.length,
        });
        const utter = new SpeechSynthesisUtterance(ch.text);
        utter.lang = 'vi-VN';
        utter.rate = ttsRateRef.current;
        if (viVoiceRef.current) utter.voice = viVoiceRef.current;
        utter.onend = () => {
          if (!ttsCancelledRef.current) speakNext();
        };
        utter.onerror = () => {
          setTtsSpeaking(false);
          setActiveTtsChunk(null);
        };
        window.speechSynthesis.speak(utter);
      };

      setTtsSpeaking(true);
      speakNext();
    },
    [],
  );

  const toggleTts = useCallback(
    (text: string) => {
      if (ttsSpeaking) {
        stopTts();
      } else {
        startTts(text);
      }
    },
    [ttsSpeaking, stopTts, startTts],
  );

  const cycleTtsRate = useCallback(() => {
    setTtsRateState((prev) => {
      const idx = TTS_RATES.indexOf(prev as (typeof TTS_RATES)[number]);
      const next = TTS_RATES[(idx + 1) % TTS_RATES.length];
      ttsRateRef.current = next;
      return next;
    });
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    wantListeningRef.current = false;
    restartCountRef.current = 0;
    clearRestartTimer();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        try {
          rec.abort();
        } catch {
          // Ignore stop errors
        }
      }
    }
    setIsListening(false);
    setInterimTranscript('');
  }, [clearRestartTimer]);

  const startRecognitionInstance = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setSttError('Trình duyệt này chưa hỗ trợ đọc chính tả.');
      wantListeningRef.current = false;
      setIsListening(false);
      return;
    }

    const rec = new Ctor();
    rec.lang = 'vi-VN';
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      restartCountRef.current = 0;
      let interimBuf = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const raw = result?.[0]?.transcript ?? '';
        if (!raw) continue;

        if (result.isFinal) {
          const clean = raw.trim();
          const norm = normalizeForDedupe(clean);
          if (!norm) continue;

          const now = Date.now();
          const prev = lastFinalRef.current;
          let emit = clean;

          // Chrome Android dedupe guard: skip identical final repeats within 2.5s
          // or slice only the newly appended tail if cumulative transcript was re-emitted.
          if (prev && now - prev.at <= 2500) {
            if (norm === prev.norm) {
              continue;
            }
            const cleanLower = clean.toLowerCase();
            const prevLower = prev.text.toLowerCase();
            if (cleanLower.startsWith(prevLower) && clean.length > prev.text.length) {
              emit = clean.slice(prev.text.length).trim();
            }
          }

          lastFinalRef.current = { text: clean, norm, at: now };
          if (emit) {
            onFinalTranscriptRef.current(emit);
          }
          setInterimTranscript('');
        } else {
          interimBuf += raw;
        }
      }
      if (interimBuf) {
        setInterimTranscript(interimBuf.trim());
      }
    };

    rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
      const msg = mapSttError(event.error);
      if (msg) {
        setSttError(msg);
      }
      if (
        event.error === 'not-allowed' ||
        event.error === 'service-not-allowed' ||
        event.error === 'audio-capture' ||
        event.error === 'network'
      ) {
        wantListeningRef.current = false;
      }
    };

    rec.onend = () => {
      if (recognitionRef.current === rec) {
        recognitionRef.current = null;
      }
      if (wantListeningRef.current && restartCountRef.current < 3) {
        restartCountRef.current += 1;
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (wantListeningRef.current) {
            startRecognitionInstance();
          }
        }, 250);
        return;
      }
      wantListeningRef.current = false;
      setIsListening(false);
      setInterimTranscript('');
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      wantListeningRef.current = false;
      setIsListening(false);
      setSttError('Không thể khởi động micro. Thử lại.');
    }
  }, [clearRestartTimer]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
      return;
    }
    setSttError(null);
    setInterimTranscript('');
    lastFinalRef.current = null;
    restartCountRef.current = 0;
    wantListeningRef.current = true;
    setIsListening(true);
    startRecognitionInstance();
  }, [isListening, stopListening, startRecognitionInstance]);

  // Stop both STT and TTS when switching chapters
  useEffect(() => {
    stopListening();
    stopTts();
    setSttError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterId]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopListening();
      stopTts();
    };
  }, [stopListening, stopTts]);

  return {
    // STT
    sttSupported,
    isListening,
    interimTranscript,
    sttError,
    toggleListening,
    stopListening,
    // TTS
    ttsSpeaking,
    ttsRate,
    setTtsRate,
    cycleTtsRate,
    activeTtsChunk,
    toggleTts,
    stopTts,
  };
}
