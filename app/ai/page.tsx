'use client';

import { FormEvent, MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Skeleton } from '@/components/ui/skeleton';
import { useBackendActions } from '@/lib/hooks/useBackendActions';
import { getTMDBImageUrl } from '@/lib/tmdb-image';
import Link from 'next/link';
import { ENABLE_AI_FEATURES } from '@/lib/features';
import { Bot, Plus, Mic, Sparkles, Send, Wand2, Popcorn, Clock3, Users, Dice6, X, Heart, CheckCircle, Bookmark, Star, AlertTriangle, RefreshCw, Tv } from '@/components/icons';
import Image from 'next/image';

type VibeType = 'default' | 'sci-fi' | 'horror' | 'romance' | 'comedy' | 'drama' | 'action' | 'mystery';

type AssistantMessage = {
  content: string;
  movies?: AIUIMovie[];
  vibe?: VibeType;
  debate?: string;
};

type ChatState = {
  userPrompt: string;
  assistant?: AssistantMessage;
};

type AIUIMovie = {
  id: number;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  release_date: string;
  vote_average: number;
  runtime?: number;
  why: string;
  contentWarning: string;
  setting: string;
  snack: string;
  recasting: string;
};

type DiscoverResponse = {
  summary: string;
  vibe: VibeType;
  debate?: string;
  movies: AIUIMovie[];
};

type SearchMovieResult = {
  id: number;
  title: string;
  release_date?: string;
};

const STARTER_CHIPS = [
  'Mind-bending Sci-Fi',
  'Feel-good 90s comedies',
  'Movies with a plot twist',
  'Peak sigma male energy movies',
  'Scene where someone survives alone on an island',
];

const QUIZ_QUESTIONS = [
  {
    q: 'Weapon pick?',
    options: ['Gun', 'Sword'],
  },
  {
    q: 'Location vibe?',
    options: ['Crowded city', 'Lonely jungle'],
  },
  {
    q: 'Music style?',
    options: ['Fast', 'Slow'],
  },
];

const VIBE_CLASSES: Record<VibeType, string> = {
  default: 'from-slate-950 via-slate-900 to-slate-950',
  'sci-fi': 'from-blue-950 via-cyan-900/30 to-indigo-950',
  horror: 'from-black via-red-950/50 to-black',
  romance: 'from-pink-950/40 via-purple-950/30 to-slate-950',
  comedy: 'from-amber-950/40 via-orange-900/20 to-slate-950',
  drama: 'from-zinc-950 via-slate-900/60 to-zinc-950',
  action: 'from-red-950/50 via-orange-950/40 to-zinc-950',
  mystery: 'from-violet-950/50 via-slate-900/60 to-black',
};

const ONLY_DIGITS_REGEX = /[^\d]/g;
const MOVIE_TYPE = 'movie' as const;

type BrowserSpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  start: () => void;
  stop: () => void;
};

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

function MovieCardSkeleton() {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-3 space-y-3">
      <Skeleton className="h-52 w-full rounded-xl bg-white/10" />
      <Skeleton className="h-4 w-2/3 bg-white/10" />
      <Skeleton className="h-3 w-full bg-white/10" />
      <Skeleton className="h-3 w-5/6 bg-white/10" />
    </div>
  );
}

function RedirectToHome() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/');
  }, [router]);
  return <div className="min-h-screen bg-background" />;
}

export default function AIPage() {
  if (!ENABLE_AI_FEATURES) {
    return <RedirectToHome />;
  }
  return <AIDiscoveryPage />;
}

function AIDiscoveryPage() {
  const {
    watchlist,
    isFavorite,
    isAlreadyWatched,
    isInWatchlist,
    addFavorite,
    removeFavorite,
    addToAlreadyWatched,
    removeFromAlreadyWatched,
    addToWatchlist,
    removeFromWatchlist,
  } = useBackendActions();
  const [prompt, setPrompt] = useState('');
  const [chat, setChat] = useState<ChatState | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftMovies, setDraftMovies] = useState<AIUIMovie[]>([]);
  const [draftDebate, setDraftDebate] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [vibe, setVibe] = useState<VibeType>('default');

  const [movieSearch, setMovieSearch] = useState('');
  const [movieSearchResults, setMovieSearchResults] = useState<SearchMovieResult[]>([]);
  const [selectedMovies, setSelectedMovies] = useState<string[]>([]);
  const [availability, setAvailability] = useState({ netflix: false, prime: false });
  const [runtimeMinutes, setRuntimeMinutes] = useState('');
  const [watchParty, setWatchParty] = useState('');

  const [quizAnswers, setQuizAnswers] = useState<string[]>([]);
  const [quizOpen, setQuizOpen] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const [isListening, setIsListening] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const canSend = prompt.trim().length > 0 && !loading;

  const vibeClass = useMemo(() => VIBE_CLASSES[vibe] ?? VIBE_CLASSES.default, [vibe]);

  useEffect(() => {
    if (!movieSearch.trim()) {
      setMovieSearchResults([]);
      return;
    }

    const timeout = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: movieSearch, type: 'movie', page: '1' });
        const res = await fetch(`/api/tmdb/search?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json() as { movies: SearchMovieResult[] };
        setMovieSearchResults((data.movies ?? []).slice(0, 8));
      } catch {
        setMovieSearchResults([]);
      }
    }, 280);

    return () => clearTimeout(timeout);
  }, [movieSearch]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  const startVoice = () => {
    const browserWindow = window as Window & {
      SpeechRecognition?: BrowserSpeechRecognitionConstructor;
      webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
    };

    const SpeechRecognition = browserWindow.SpeechRecognition || browserWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Voice input is not supported in this browser.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) setPrompt((prev) => `${prev} ${transcript}`.trim());
    };
    recognitionRef.current = recognition;
    recognition.start();
  };

  const submitPrompt = async (nextPrompt?: string) => {
    const userPrompt = (nextPrompt ?? prompt).trim();
    if (!userPrompt || loading) return;

    setLoading(true);
    setError('');
    setDraftText('');
    setDraftMovies([]);
    setDraftDebate('');
    const requestMessages = chat?.assistant
      ? [
        { role: 'user' as const, content: chat.userPrompt },
        { role: 'assistant' as const, content: chat.assistant.content },
        { role: 'user' as const, content: userPrompt },
      ]
      : [{ role: 'user' as const, content: userPrompt }];
    setChat({ userPrompt });
    setPrompt('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/ai/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: requestMessages,
          selectedMovies,
          availability,
          runtimeMinutes: runtimeMinutes.trim() ? Number(runtimeMinutes) : null,
          watchParty,
          watchlist: watchlist.map((item) => item.title),
          recommendationCount: 10,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || 'Failed to get AI response');
      }

      const result = data as DiscoverResponse;
      const assistantText = result.summary || 'Done ✨';
      const assistantMovies = result.movies || [];
      const assistantVibe = result.vibe || 'default';
      const assistantDebate = result.debate || '';
      setVibe(assistantVibe);
      setDraftText(assistantText);
      setDraftMovies(assistantMovies);
      setDraftDebate(assistantDebate);
      setChat({
        userPrompt,
        assistant: {
          content: assistantText,
          movies: assistantMovies,
          vibe: assistantVibe,
          debate: assistantDebate || undefined,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Request failed';
      setError(message);
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await submitPrompt();
  };

  const toggleSelectedMovie = (title: string) => {
    setSelectedMovies((prev) =>
      prev.includes(title) ? prev.filter((item) => item !== title) : [...prev, title]
    );
  };

  const runSurpriseFromWatchlist = async () => {
    const watchlistTitles = watchlist.map((item) => item.title).slice(0, 10);
    const generatedPrompt = watchlistTitles.length
      ? `Surprise me based on my watchlist: ${watchlistTitles.join(', ')}`
      : 'Surprise me with a personalized movie night pick.';
    await submitPrompt(generatedPrompt);
  };

  const applyQuizAnswer = (value: string) => {
    setQuizAnswers((prev) => {
      const updated = [...prev, value];
      if (updated.length === QUIZ_QUESTIONS.length) {
        const quizPrompt = `Based on quiz answers (${updated.join(', ')}), pick the best movie for me.`;
        setQuizOpen(false);
        setQuizAnswers([]);
        void submitPrompt(quizPrompt);
      }
      return updated;
    });
  };

  const handleLikeToggle = (event: MouseEvent, movie: AIUIMovie) => {
    event.preventDefault();
    event.stopPropagation();
    if (isFavorite(movie.id, MOVIE_TYPE)) {
      removeFavorite(movie.id, MOVIE_TYPE);
      return;
    }
    addFavorite({
      id: movie.id,
      type: MOVIE_TYPE,
      title: movie.title,
      poster_path: movie.poster_path,
      overview: movie.overview,
      vote_average: movie.vote_average,
      date: movie.release_date,
    });
  };

  const handleWatchedToggle = (event: MouseEvent, movie: AIUIMovie) => {
    event.preventDefault();
    event.stopPropagation();
    if (isAlreadyWatched(movie.id, MOVIE_TYPE)) {
      removeFromAlreadyWatched(movie.id, MOVIE_TYPE);
      return;
    }
    addToAlreadyWatched({
      id: movie.id,
      type: MOVIE_TYPE,
      title: movie.title,
      poster_path: movie.poster_path,
      addedAt: Date.now(),
    });
  };

  const handleWatchlistToggle = (event: MouseEvent, movie: AIUIMovie) => {
    event.preventDefault();
    event.stopPropagation();
    if (isInWatchlist(movie.id, MOVIE_TYPE)) {
      removeFromWatchlist(movie.id, MOVIE_TYPE);
      return;
    }
    addToWatchlist({
      id: movie.id,
      type: MOVIE_TYPE,
      title: movie.title,
      poster_path: movie.poster_path,
      addedAt: Date.now(),
    });
  };

  return (
    <div className={`min-h-screen bg-gradient-to-br ${vibeClass} transition-colors duration-700`}>
      <Header />
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold flex items-center gap-3">
              <Sparkles className="w-8 h-8 text-cyan-300" />
              AI Movie Search & Discovery
            </h1>
            <p className="text-sm text-white/70">
              Powered by Groq + TMDB • supports slang, scene-based search, debate mode, snack pairing, and watch-party prompts.
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-cyan-400/30 bg-black/35 backdrop-blur-xl p-4 sm:p-6">
            <div className="flex flex-wrap gap-2">
              {selectedMovies.map((title) => (
                <Badge key={title} className="bg-cyan-500/20 text-cyan-200 border border-cyan-300/40">
                  {title}
                  <button
                    type="button"
                    className="ml-2"
                    onClick={() => toggleSelectedMovie(title)}
                    aria-label={`Remove ${title}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </Badge>
              ))}
            </div>

            <div className="relative">
              <textarea
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                placeholder="Ask anything... 'Suggest mind-bending sci-fi under 120 mins', 'Konsi dekhu? Interstellar vs The Martian', 'Wo movie with volleyball on island'..."
                className="w-full min-h-36 rounded-2xl border border-cyan-300/40 bg-slate-900/70 px-4 py-4 pr-28 text-sm outline-none focus:ring-2 focus:ring-cyan-400/60"
              />
              <div className="absolute top-3 right-3 flex items-center gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button type="button" size="icon" variant="secondary" className="rounded-full bg-cyan-500/20 hover:bg-cyan-500/35">
                      <Plus className="w-4 h-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80 bg-slate-950/95 border-white/10">
                    <p className="text-xs text-white/70 mb-2">Suggest movies like...</p>
                    <Input
                      value={movieSearch}
                      onChange={(event) => setMovieSearch(event.target.value)}
                      placeholder="Search movie title..."
                      className="mb-2"
                    />
                    <div className="max-h-56 overflow-auto space-y-1">
                      {movieSearchResults.map((movie) => {
                        const isSelected = selectedMovies.includes(movie.title);
                        return (
                          <button
                            key={movie.id}
                            type="button"
                            onClick={() => toggleSelectedMovie(movie.title)}
                            className={`w-full text-left px-2 py-1.5 rounded-lg text-sm transition ${
                              isSelected ? 'bg-cyan-500/20 text-cyan-200' : 'hover:bg-white/10'
                            }`}
                          >
                            {movie.title} {movie.release_date ? `(${movie.release_date.slice(0, 4)})` : ''}
                          </button>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>

                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  className={`rounded-full ${isListening ? 'bg-red-500/40' : 'bg-cyan-500/20 hover:bg-cyan-500/35'}`}
                  onClick={startVoice}
                >
                  <Mic className="w-4 h-4" />
                </Button>
              </div>
              <p className="absolute bottom-3 right-3 text-[11px] text-cyan-200/70">Groq AI</p>
            </div>

            {!prompt.trim() && !chat && (
              <div className="flex flex-wrap gap-2">
                {STARTER_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setPrompt(chip)}
                    className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            )}

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className="text-xs text-white/70 flex items-center gap-2"><Wand2 className="w-3.5 h-3.5" />Availability Filters</label>
                <div className="flex items-center justify-between rounded-lg border border-white/10 px-3 py-2">
                  <span className="text-sm">Netflix</span>
                  <Switch checked={availability.netflix} onCheckedChange={(checked) => setAvailability((prev) => ({ ...prev, netflix: checked }))} />
                </div>
                <div className="flex items-center justify-between rounded-lg border border-white/10 px-3 py-2">
                  <span className="text-sm">Prime Video</span>
                  <Switch checked={availability.prime} onCheckedChange={(checked) => setAvailability((prev) => ({ ...prev, prime: checked }))} />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-white/70 flex items-center gap-2"><Clock3 className="w-3.5 h-3.5" />I Have Only X Minutes</label>
                <Input
                  value={runtimeMinutes}
                  onChange={(event) => setRuntimeMinutes(event.target.value.replace(ONLY_DIGITS_REGEX, ''))}
                  placeholder="e.g. 105"
                />
                <label className="text-xs text-white/70 flex items-center gap-2"><Users className="w-3.5 h-3.5" />Watch-Party Planner</label>
                <Input
                  value={watchParty}
                  onChange={(event) => setWatchParty(event.target.value)}
                  placeholder="2 adults + 12-year-old, no animation"
                />
              </div>

              <div className="space-y-2">
                <Button type="button" className="w-full justify-start" variant="secondary" onClick={runSurpriseFromWatchlist}>
                  <Sparkles className="w-4 h-4 mr-2" /> Surprise me based on my Watchlist
                </Button>
                <Button
                  type="button"
                  className="w-full justify-start"
                  variant="secondary"
                  onClick={() => setPrompt('Suggest a movie for two adults and a 12-year-old that is not animated.')}
                >
                  <Users className="w-4 h-4 mr-2" /> Watch-Party helper prompt
                </Button>
                <Button type="button" className="w-full justify-start" variant="secondary" onClick={() => setQuizOpen((prev) => !prev)}>
                  <Dice6 className="w-4 h-4 mr-2" /> Play AI Quiz
                </Button>
              </div>
            </div>

            {quizOpen && (
              <div className="rounded-xl border border-white/10 p-3">
                <p className="text-sm mb-2">Don&apos;t Make Me Think quiz ({QUIZ_QUESTIONS.length} quick picks):</p>
                <p className="text-xs text-white/70 mb-3">{QUIZ_QUESTIONS[quizAnswers.length]?.q}</p>
                <div className="flex gap-2">
                  {QUIZ_QUESTIONS[quizAnswers.length]?.options.map((option) => (
                    <Button key={option} type="button" size="sm" variant="outline" onClick={() => applyQuizAnswer(option)}>
                      {option}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Button type="submit" disabled={!canSend} className="bg-cyan-500 hover:bg-cyan-400 text-black font-semibold">
                <Send className="w-4 h-4 mr-2" />
                {loading ? 'Thinking...' : 'Ask AI'}
              </Button>
              {loading && (
                <Button type="button" variant="outline" onClick={() => abortRef.current?.abort()}>
                  Stop
                </Button>
              )}
            </div>
          </form>

          {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-red-300 text-sm">{error}</div>}

          <div className="space-y-5">
            {chat && (
              <div className="space-y-3">
                <div className="rounded-2xl p-4 border border-white/10 bg-white/5">
                  <div className="flex items-start gap-3">
                    <Sparkles className="w-5 h-5 mt-0.5 text-white/70" />
                    <p className="text-sm leading-6 whitespace-pre-wrap">{chat.userPrompt}</p>
                  </div>
                </div>

                {chat.assistant && (
                  <>
                    <div className="rounded-2xl p-4 border border-cyan-400/30 bg-cyan-950/30 shadow-[0_0_45px_rgba(34,211,238,0.12)] transition-all duration-300">
                      <div className="flex items-start gap-3">
                        <Bot className="w-5 h-5 mt-0.5 text-cyan-300" />
                        <p className="text-sm leading-6 whitespace-pre-wrap">{chat.assistant.content}</p>
                      </div>
                    </div>

                    {chat.assistant.debate && (
                      <div className="rounded-xl border border-purple-400/30 bg-purple-950/20 p-3 text-sm flex items-start gap-2">
                        <Sparkles className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
                        <span><strong>Movie Versus:</strong> {chat.assistant.debate}</span>
                      </div>
                    )}

                    {chat.assistant.movies && chat.assistant.movies.length > 0 && (
                      <TooltipProvider>
                        <div className="max-w-3xl space-y-4">
                          {chat.assistant.movies.map((movie) => (
                            <div key={movie.id} className="rounded-2xl border border-cyan-300/20 bg-black/45 overflow-hidden transition-all duration-300 hover:border-cyan-300/40 hover:-translate-y-1">
                              <div className="grid md:grid-cols-[220px_1fr]">
                                {movie.id > 0 ? (
                                  <Link href={`/detail/movie/${movie.id}`} className="relative block aspect-[2/3] md:aspect-auto md:h-full min-h-72">
                                    <Image
                                      src={getTMDBImageUrl(movie.poster_path, 'w342') ?? '/placeholder.svg'}
                                      alt={movie.title}
                                      fill
                                      className="object-cover"
                                    />
                                  </Link>
                                ) : (
                                  <div className="relative aspect-[2/3] md:aspect-auto md:h-full min-h-72">
                                    <Image
                                      src={getTMDBImageUrl(movie.poster_path, 'w342') ?? '/placeholder.svg'}
                                      alt={movie.title}
                                      fill
                                      className="object-cover"
                                    />
                                  </div>
                                )}
                                <div className="p-4 space-y-2">
                                  <div className="flex items-start justify-between gap-2">
                                    {movie.id > 0 ? (
                                      <Link href={`/detail/movie/${movie.id}`} className="font-semibold text-base hover:text-cyan-300 transition-colors">
                                        {movie.title}
                                      </Link>
                                    ) : (
                                      <h3 className="font-semibold text-base">{movie.title}</h3>
                                    )}
                                    <div className="flex items-center gap-2 shrink-0">
                                      <Badge className="bg-yellow-500/20 text-yellow-200 border border-yellow-400/30 gap-1">
                                        <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
                                        {movie.vote_average.toFixed(1)}
                                      </Badge>
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-8 w-8 rounded-full bg-black/50 hover:bg-red-600/70"
                                        onClick={(event) => handleLikeToggle(event, movie)}
                                        title={isFavorite(movie.id, MOVIE_TYPE) ? 'Unlike' : 'Like'}
                                      >
                                        <Heart
                                          className="w-4 h-4"
                                          fill={isFavorite(movie.id, MOVIE_TYPE) ? 'currentColor' : 'none'}
                                          color={isFavorite(movie.id, MOVIE_TYPE) ? '#ef4444' : 'white'}
                                        />
                                      </Button>
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-8 w-8 rounded-full bg-black/50 hover:bg-green-600/70"
                                        onClick={(event) => handleWatchedToggle(event, movie)}
                                        title={isAlreadyWatched(movie.id, MOVIE_TYPE) ? 'Remove from watched' : 'Mark as watched'}
                                      >
                                        <CheckCircle
                                          className="w-4 h-4"
                                          fill={isAlreadyWatched(movie.id, MOVIE_TYPE) ? 'currentColor' : 'none'}
                                          color={isAlreadyWatched(movie.id, MOVIE_TYPE) ? '#22c55e' : 'white'}
                                        />
                                      </Button>
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-8 w-8 rounded-full bg-black/50 hover:bg-purple-600/70"
                                        onClick={(event) => handleWatchlistToggle(event, movie)}
                                        title={isInWatchlist(movie.id, MOVIE_TYPE) ? 'Remove from watchlist' : 'Add to watchlist'}
                                      >
                                        <Bookmark
                                          className="w-4 h-4"
                                          fill={isInWatchlist(movie.id, MOVIE_TYPE) ? 'currentColor' : 'none'}
                                          color={isInWatchlist(movie.id, MOVIE_TYPE) ? '#c084fc' : 'white'}
                                        />
                                      </Button>
                                    </div>
                                  </div>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <button type="button" className="text-xs inline-flex items-center gap-1 rounded-full border border-cyan-300/35 px-2 py-0.5 text-cyan-200">
                                        Why this movie?
                                      </button>
                                    </TooltipTrigger>
                                    <TooltipContent side="bottom" className="max-w-xs">
                                      {movie.why}
                                    </TooltipContent>
                                  </Tooltip>
                                  <p className="text-xs text-white/75 flex items-start gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                    <span><strong>Content:</strong> {movie.contentWarning}</span>
                                  </p>
                                  <p className="text-xs text-white/75 flex items-start gap-1.5">
                                    <Tv className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" />
                                    <span><strong>Setting:</strong> {movie.setting}</span>
                                  </p>
                                  <p className="text-xs text-white/75 flex items-start gap-1.5">
                                    <Popcorn className="w-3.5 h-3.5 text-yellow-300 shrink-0 mt-0.5" />
                                    <span><strong>Snack:</strong> {movie.snack}</span>
                                  </p>
                                  <p className="text-xs text-fuchsia-200/90 flex items-start gap-1.5">
                                    <RefreshCw className="w-3.5 h-3.5 text-fuchsia-300 shrink-0 mt-0.5" />
                                    <span><strong>Recasting:</strong> {movie.recasting}</span>
                                  </p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </TooltipProvider>
                    )}
                  </>
                )}
              </div>
            )}

            {loading && (
              <div className="space-y-3">
                <div className="rounded-2xl p-4 border border-cyan-400/30 bg-cyan-950/30 animate-pulse">
                  <div className="flex items-start gap-3">
                    <Bot className="w-5 h-5 mt-0.5 text-cyan-300" />
                    <p className="text-sm leading-6 whitespace-pre-wrap">{draftText || 'Thinking...'}</p>
                  </div>
                  {draftDebate && (
                    <div className="mt-2 rounded-lg border border-purple-400/30 bg-purple-950/20 p-2 text-sm flex items-start gap-2">
                      <Sparkles className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
                      <span><strong>Movie Versus:</strong> {draftDebate}</span>
                    </div>
                  )}
                </div>

                <div className="max-w-3xl space-y-4">
                  {draftMovies.map((movie) => (
                    <div key={`draft-${movie.id}`} className="rounded-2xl border border-cyan-300/20 bg-black/45 overflow-hidden">
                      <div className="grid md:grid-cols-[220px_1fr]">
                        <div className="relative aspect-[2/3] md:aspect-auto md:h-full min-h-72">
                          <Image
                            src={getTMDBImageUrl(movie.poster_path, 'w342') ?? '/placeholder.svg'}
                            alt={movie.title}
                            fill
                            className="object-cover"
                          />
                        </div>
                        <div className="p-4 space-y-1">
                          <p className="font-semibold text-sm">{movie.title}</p>
                          <p className="text-xs text-cyan-200">{movie.why}</p>
                        </div>
                      </div>
                    </div>
                  ))}

                  {draftMovies.length === 0 && (
                    <div className="max-w-sm">
                      <MovieCardSkeleton />
                    </div>
                  )}
                </div>
              </div>
            )}

            {!loading && !chat && (
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6 text-sm text-white/70">
                <div className="flex items-center gap-2 mb-2"><Popcorn className="w-4 h-4" /> Try conversational follow-ups like:</div>
                <ul className="list-disc pl-5 space-y-1">
                  <li>&quot;Make them more recent&quot;</li>
                  <li>&quot;Exclude horror&quot;</li>
                  <li>&quot;Only Netflix picks under 100 mins&quot;</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
