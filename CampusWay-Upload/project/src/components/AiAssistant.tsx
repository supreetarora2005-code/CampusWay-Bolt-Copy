import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bot, Send, X, Sparkles, MapPin, Mic, MicOff } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageContext';
import { useCampusDirectory } from '@/data/verified-campus';
import {
  createCampusSearchPlaces,
  resolveCampusLocations,
  type CampusSearchMatch,
} from '@/data/location-search';

interface Message {
  role: 'bot' | 'user';
  text: string;
  match?: CampusSearchMatch;
  choices?: CampusSearchMatch[];
}

interface SpeechRecognitionResultLike {
  0?: { transcript: string };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

const SUGGESTIONS: Record<'en' | 'kn' | 'hi', string[]> = {
  en: ['Mech block', 'Civil', 'Canteen', 'Admin block'],
  kn: ['ಗ್ರಂಥಾಲಯ ಎಲ್ಲಿದೆ?', 'ಕ್ಯಾಂಟೀನ್', 'ಇಸಿಇ ಇಲಾಖೆ', 'ಆಡಳಿತ ಬ್ಲಾಕ್'],
  hi: ['पुस्तकालय कहां है?', 'कैंटीन', 'ईसीई विभाग', 'प्रशासनिक ब्लॉक'],
};

export default function AiAssistant() {
  const { lang, t } = useLanguage();
  const navigate = useNavigate();
  const { locations, entries, isLoading } = useCampusDirectory();
  const searchPlaces = useMemo(() => createCampusSearchPlaces(locations, entries), [locations, entries]);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    setMessages([{ role: 'bot', text: t('ai.greeting') }]);
  }, [lang, t]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, typing, open]);

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const openMatch = (match: CampusSearchMatch) => {
    setOpen(false);
    if (match.place.kind === 'survey') {
      navigate(`/explore?surveyDestination=${encodeURIComponent(match.place.slug)}`);
      return;
    }
    if (match.place.kind === 'verified') {
      navigate(`/explore?destination=${encodeURIComponent(match.place.slug)}`);
      return;
    }
    navigate(`/directory?q=${encodeURIComponent(match.place.name)}`);
  };

  const getMatchMessage = (match: CampusSearchMatch) => {
    const name = lang === 'kn' && match.place.nameKn
      ? match.place.nameKn
      : lang === 'hi' && match.place.nameHi
        ? match.place.nameHi
        : match.place.name;
    const mapping = match.resolvedDestination
      ? `“${match.matchedAlias ?? match.place.name}” → ${match.resolvedDestination}. `
      : '';
    if (match.place.kind === 'survey') {
      return `${mapping}${name} is an original survey point (${match.place.sourceDetails}). It is awaiting review and cannot be used for confirmed walking directions.`;
    }
    if (match.place.kind === 'directory') {
      return `${mapping}${name} is listed in the campus directory, but does not have a verified map coordinate yet.`;
    }
    return `${mapping}${name} is a verified campus location. Use the map to view it or request directions if routing is enabled.`;
  };

  const ask = (raw: string) => {
    const query = raw.trim();
    if (!query) return;
    setMessages((current) => [...current, { role: 'user', text: query }]);
    setInput('');
    setTyping(true);
    window.setTimeout(() => {
      const matches = resolveCampusLocations(query, searchPlaces);
      setTyping(false);
      if (matches.length === 0) {
        setMessages((current) => [...current, {
          role: 'bot',
          text: isLoading ? 'Campus locations are still loading. Please try again in a moment.' : t('ai.notFound'),
        }]);
        return;
      }
      if (matches.length > 1) {
        const destinations = Array.from(new Set(matches.map((match) => match.resolvedDestination ?? match.place.name)));
        setMessages((current) => [...current, {
          role: 'bot',
          text: `I found ${matches.length} matching campus records${destinations.length ? ` for ${destinations.join(', ')}` : ''}. Select the intended point; survey candidates are not confirmed routes.`,
          choices: matches,
        }]);
        return;
      }
      const match = matches[0];
      setMessages((current) => [...current, { role: 'bot', text: getMatchMessage(match), match }]);
    }, 250);
  };

  const startVoiceSearch = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
      setIsListening(false);
      return;
    }

    const speechWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const SpeechRecognitionApi = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognitionApi) {
      setVoiceError('Voice search is not supported by this browser. Use the text search instead.');
      return;
    }

    const recognition = new SpeechRecognitionApi();
    recognition.lang = lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? '')
        .join(' ')
        .trim();
      if (transcript) ask(transcript);
    };
    recognition.onerror = () => {
      setVoiceError('Voice search could not start. Check microphone permission or use text search.');
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = recognition;
    setVoiceError('');
    setIsListening(true);
    try {
      recognition.start();
    } catch {
      setVoiceError('Voice search could not start. Use the text search instead.');
      setIsListening(false);
      recognitionRef.current = null;
    }
  };

  return (
    <>
      {/* Floating button */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-teal-500 text-white shadow-xl shadow-teal-500/40 transition hover:scale-105 hover:bg-teal-600"
          aria-label={t('ai.title')}
        >
          <Sparkles size={22} />
        </button>
      )}

      {/* Panel */}
      {open && (
        <div className="fixed bottom-4 right-4 z-50 flex h-[520px] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-center gap-3 bg-navy-900 px-4 py-3.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/20 text-teal-400">
              <Bot size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white">{t('ai.title')}</p>
              <p className="truncate text-xs text-navy-200">{t('ai.subtitle')}</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-navy-200 transition hover:bg-white/10 hover:text-white"
              aria-label="Close assistant"
            >
              <X size={17} />
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-navy-50/60 px-4 py-4">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'rounded-br-md bg-teal-500 text-white'
                      : 'rounded-bl-md border border-navy-100 bg-white text-navy-800'
                  }`}
                >
                  <p>{m.text}</p>
                  {(m.match || m.choices?.length) && (
                    <div className="mt-2.5 flex flex-col gap-2 border-t border-navy-100 pt-2.5">
                      {(m.match ? [m.match] : m.choices ?? []).map((match, index) => (
                        <div key={`${match.place.id}-${index}`} className="rounded-xl bg-navy-50 px-3 py-2.5">
                          <p className="text-xs font-semibold text-navy-900">{match.place.name}</p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-navy-600">
                            {match.place.kind === 'survey'
                              ? `${match.place.sourceDetails} · review candidate`
                              : match.place.kind === 'directory'
                                ? 'Directory listing · no verified map coordinate'
                                : 'Verified campus location'}
                          </p>
                          <button
                            type="button"
                            onClick={() => openMatch(match)}
                            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
                          >
                            <MapPin size={12} />
                            {match.place.kind === 'survey'
                              ? 'Inspect survey point'
                              : match.place.kind === 'directory'
                                ? 'Open directory result'
                                : t('ai.navigateTo')}
                          </button>
                          {match.place.kind === 'verified' && (
                            <Link
                              to={`/location/${match.place.slug}`}
                              onClick={() => setOpen(false)}
                              className="ml-3 inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
                            >
                              {t('ai.viewDetails')}
                            </Link>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {typing && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-md border border-navy-100 bg-white px-4 py-3">
                  <span className="flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:0ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-teal-500 [animation-delay:300ms]" />
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Suggestions */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-navy-100 bg-white px-3 py-2">
            {SUGGESTIONS[lang].map((s) => (
              <button
                key={s}
                onClick={() => ask(s)}
                className="shrink-0 rounded-full bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700 ring-1 ring-teal-200 transition hover:bg-teal-100"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="flex items-center gap-2 border-t border-navy-100 bg-white p-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('ai.placeholder')}
              aria-label="Search campus destinations"
              className="min-w-0 flex-1 rounded-xl border border-navy-200 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/30"
            />
            <button
              type="button"
              onClick={startVoiceSearch}
              aria-label={isListening ? 'Stop voice search' : 'Start voice search'}
              aria-pressed={isListening}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${isListening ? 'bg-amber-100 text-amber-900' : 'bg-navy-50 text-navy-700 hover:bg-teal-50 hover:text-teal-800'}`}
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
            <button
              type="submit"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-500 text-white transition hover:bg-teal-600"
              aria-label={t('ai.send') ?? 'Send'}
            >
              <Send size={16} />
            </button>
          </form>
          {isListening && <p className="border-t border-navy-100 px-4 py-2 text-xs text-navy-600" role="status">Listening for a destination…</p>}
          {voiceError && <p className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-800" role="alert">{voiceError}</p>}
        </div>
      )}
    </>
  );
}
