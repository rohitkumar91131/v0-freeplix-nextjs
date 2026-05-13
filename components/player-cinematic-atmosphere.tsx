'use client';

import { RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { TMDBMovie, TMDBTVShow } from '@/lib/tmdb';
import { getTMDBImageUrl } from '@/lib/tmdb-image';

type MediaItem = TMDBMovie | TMDBTVShow;
type RGB = [number, number, number];
type NavigatorWithDeviceMemory = Navigator & { deviceMemory?: number };

type AtmospherePalette = {
  deep: RGB;
  accent: RGB;
  highlight: RGB;
  shadow: RGB;
  ambient: RGB;
};

type AudioMetrics = {
  bass: number;
  loudness: number;
  quiet: number;
  peak: number;
  energy: number;
};

export type CinematicDynamics = {
  palette: {
    deep: string;
    accent: string;
    highlight: string;
    shadow: string;
    ambient: string;
  };
  audio: AudioMetrics;
  quality: number;
};

type Props = {
  item: MediaItem;
  playerRef: RefObject<HTMLElement | null>;
  onDynamicsChange?: (dynamics: CinematicDynamics) => void;
};

const DEFAULT_PALETTE: AtmospherePalette = {
  deep: [7, 10, 22],
  accent: [29, 65, 117],
  highlight: [99, 184, 255],
  shadow: [17, 8, 22],
  ambient: [33, 45, 82],
};

const COLOR_QUANTIZATION_DIVISOR = 26;
const DEFAULT_DEVICE_MEMORY_GB = 8;
const FFT_BYTE_MAX_VALUE = 255;
const FFT_BYTE_NORMALIZATION_FACTOR = 1 / FFT_BYTE_MAX_VALUE;
const PIXEL_SAMPLE_STRIDE = 16;
const BASS_FREQUENCY_RATIO = 0.08;
const PEAK_THRESHOLD_RATIO = 0.84;
const PEAK_AMPLIFICATION_FACTOR = 1.45;
const MIN_ANALYSER_BIN_COUNT = 1;

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

function rgbToCss([r, g, b]: RGB, alpha = 1) {
  return `rgba(${Math.round(clamp(r, 0, 255))}, ${Math.round(clamp(g, 0, 255))}, ${Math.round(clamp(b, 0, 255))}, ${clamp(alpha)})`;
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }

  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): RGB {
  if (s === 0) {
    const v = l * 255;
    return [v, v, v];
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    let v = t;
    if (v < 0) v += 1;
    if (v > 1) v -= 1;
    if (v < 1 / 6) return p + (q - p) * 6 * v;
    if (v < 1 / 2) return q;
    if (v < 2 / 3) return p + (q - p) * (2 / 3 - v) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  return [hue2rgb(p, q, h + 1 / 3) * 255, hue2rgb(p, q, h) * 255, hue2rgb(p, q, h - 1 / 3) * 255];
}

function refineCinematicColor(rgb: RGB, darknessBias: number): RGB {
  const [h, rawS, rawL] = rgbToHsl(rgb);
  const s = clamp(rawS * 0.9 + 0.08, 0.12, 0.7);
  const l = clamp(rawL * 0.78 - darknessBias * 0.1, 0.08, 0.72);
  return hslToRgb(h, s, l);
}

function getMoodVector(item: MediaItem) {
  const genres = (item.genres || []).map((genre) => genre.name.toLowerCase());
  const text = `${item.overview || ''} ${genres.join(' ')}`.toLowerCase();

  const moodProfiles: Record<string, { hueShift: number; sat: number; darkness: number }> = {
    horror: { hueShift: -0.015, sat: 0.08, darkness: 0.28 },
    thriller: { hueShift: 0.01, sat: 0.06, darkness: 0.18 },
    sciFi: { hueShift: 0.04, sat: 0.12, darkness: 0.14 },
    romance: { hueShift: 0.09, sat: 0.14, darkness: 0.05 },
    fantasy: { hueShift: 0.06, sat: 0.1, darkness: 0.1 },
    action: { hueShift: 0.015, sat: 0.1, darkness: 0.08 },
    drama: { hueShift: 0.02, sat: 0.05, darkness: 0.1 },
  };

  let hueShift = 0;
  let satBoost = 0;
  let darkness = 0.12;

  const has = (needle: string) => text.includes(needle);

  if (genres.some((genre) => genre.includes('horror')) || has('horror') || has('haunt')) {
    hueShift += moodProfiles.horror.hueShift;
    satBoost += moodProfiles.horror.sat;
    darkness += moodProfiles.horror.darkness;
  }
  if (genres.some((genre) => genre.includes('thriller')) || has('murder') || has('tension')) {
    hueShift += moodProfiles.thriller.hueShift;
    satBoost += moodProfiles.thriller.sat;
    darkness += moodProfiles.thriller.darkness;
  }
  if (genres.some((genre) => genre.includes('science fiction')) || has('space') || has('future')) {
    hueShift += moodProfiles.sciFi.hueShift;
    satBoost += moodProfiles.sciFi.sat;
    darkness += moodProfiles.sciFi.darkness;
  }
  if (genres.some((genre) => genre.includes('romance')) || has('love') || has('heart')) {
    hueShift += moodProfiles.romance.hueShift;
    satBoost += moodProfiles.romance.sat;
    darkness += moodProfiles.romance.darkness;
  }
  if (genres.some((genre) => genre.includes('fantasy')) || has('magic') || has('legend')) {
    hueShift += moodProfiles.fantasy.hueShift;
    satBoost += moodProfiles.fantasy.sat;
    darkness += moodProfiles.fantasy.darkness;
  }
  if (genres.some((genre) => genre.includes('action')) || has('battle') || has('war')) {
    hueShift += moodProfiles.action.hueShift;
    satBoost += moodProfiles.action.sat;
    darkness += moodProfiles.action.darkness;
  }
  if (genres.some((genre) => genre.includes('drama')) || has('family')) {
    hueShift += moodProfiles.drama.hueShift;
    satBoost += moodProfiles.drama.sat;
    darkness += moodProfiles.drama.darkness;
  }

  const vote = clamp(item.vote_average / 10, 0, 1);
  const cinematicIntensity = clamp(0.2 + vote * 0.65 + satBoost * 0.2, 0.18, 0.95);

  return {
    hueShift,
    satBoost,
    darkness: clamp(darkness, 0.04, 0.42),
    intensity: cinematicIntensity,
  };
}

async function sampleBackdropDominants(imageUrl: string | null): Promise<RGB[]> {
  if (!imageUrl) return [];

  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.decoding = 'async';

  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('image-load-failed'));
    image.src = imageUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = 44;
  canvas.height = 44;

  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return [];

  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);

  const bins = new Map<number, { color: RGB; weight: number }>();

  for (let i = 0; i < data.length; i += PIXEL_SAMPLE_STRIDE) {
    const alpha = data[i + 3] / 255;
    if (alpha < 0.5) continue;

    const color: RGB = [data[i], data[i + 1], data[i + 2]];
    const [, saturation, lightness] = rgbToHsl(color);

    if (lightness < 0.03 || lightness > 0.95) continue;

    const quantizedR = Math.round(color[0] / COLOR_QUANTIZATION_DIVISOR);
    const quantizedG = Math.round(color[1] / COLOR_QUANTIZATION_DIVISOR);
    const quantizedB = Math.round(color[2] / COLOR_QUANTIZATION_DIVISOR);
    const quantizedKey = (quantizedR << 16) | (quantizedG << 8) | quantizedB;
    const cinematicWeight = (saturation + 0.08) * (1 - Math.abs(lightness - 0.45)) + 0.04;

    const existing = bins.get(quantizedKey);
    if (existing) {
      existing.weight += cinematicWeight;
    } else {
      bins.set(quantizedKey, { color, weight: cinematicWeight });
    }
  }

  return [...bins.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5)
    .map((entry) => entry.color);
}

function buildAIPalette(item: MediaItem, dominants: RGB[]): AtmospherePalette {
  const mood = getMoodVector(item);
  const primarySource = dominants[0] || DEFAULT_PALETTE.accent;
  const secondarySource = dominants[1] || mixRgb(primarySource, DEFAULT_PALETTE.highlight, 0.4);
  const tertiarySource = dominants[2] || mixRgb(primarySource, secondarySource, 0.5);

  const primaryRefined = refineCinematicColor(primarySource, mood.darkness * 0.72);
  const secondaryRefined = refineCinematicColor(secondarySource, mood.darkness * 0.62);
  const tertiaryRefined = refineCinematicColor(tertiarySource, mood.darkness * 0.52);

  const [baseHue, baseSat, baseLight] = rgbToHsl(primaryRefined);
  const sourceFaithfulHueShift = clamp(mood.hueShift, -0.015, 0.015);
  const shiftedHue = (baseHue + sourceFaithfulHueShift + 1) % 1;

  const accent = hslToRgb(
    shiftedHue,
    clamp(baseSat + mood.satBoost * 0.18, 0.2, 0.8),
    clamp(baseLight + 0.05, 0.16, 0.58)
  );

  const deep = hslToRgb(shiftedHue, clamp(baseSat * 0.58, 0.12, 0.42), clamp(baseLight * 0.33, 0.06, 0.22));
  const shadow = hslToRgb((shiftedHue + 0.012) % 1, clamp(baseSat * 0.42, 0.1, 0.38), clamp(baseLight * 0.2, 0.04, 0.15));

  const [terHue, terSat, terLight] = rgbToHsl(tertiaryRefined);
  const highlight = hslToRgb(
    (terHue + sourceFaithfulHueShift * 0.35 + 1) % 1,
    clamp(terSat + 0.08, 0.22, 0.84),
    clamp(terLight + 0.1, 0.22, 0.72)
  );

  const ambient = mixRgb(mixRgb(accent, secondaryRefined, 0.48), highlight, 0.3);

  return {
    deep,
    accent,
    highlight,
    shadow,
    ambient,
  };
}

function evolvePalette(palette: AtmospherePalette, intensity: number): AtmospherePalette {
  const microHueDrift = 0.003 + intensity * 0.002;

  const shift = (rgb: RGB, lightnessRange: number, saturationRange: number): RGB => {
    const [h, s, l] = rgbToHsl(rgb);
    return hslToRgb(
      (h + (Math.random() - 0.5) * microHueDrift + 1) % 1,
      clamp(s + (Math.random() - 0.5) * saturationRange, 0.14, 0.88),
      clamp(l + (Math.random() - 0.5) * lightnessRange, 0.05, 0.8)
    );
  };

  return {
    deep: shift(palette.deep, 0.014, 0.018),
    accent: shift(palette.accent, 0.016, 0.022),
    highlight: shift(palette.highlight, 0.018, 0.024),
    shadow: shift(palette.shadow, 0.012, 0.014),
    ambient: shift(palette.ambient, 0.015, 0.02),
  };
}

function useDriftMotion(multiplier: number, intervalMs: number, energy: number, quality: number) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);

  const sx = useSpring(x, { stiffness: 35, damping: 24, mass: 1.5 });
  const sy = useSpring(y, { stiffness: 33, damping: 26, mass: 1.4 });
  const ss = useSpring(scale, { stiffness: 28, damping: 20, mass: 1.2 });

  useEffect(() => {
    const tick = () => {
      const range = (35 + energy * 95) * multiplier * quality;
      x.set((Math.random() - 0.5) * range);
      y.set((Math.random() - 0.5) * range * 0.8);
      scale.set(1 + (Math.random() - 0.5) * 0.12 * multiplier + energy * 0.03);
    };

    tick();
    const timer = window.setInterval(tick, intervalMs + Math.round(Math.random() * 1400));
    return () => window.clearInterval(timer);
  }, [energy, intervalMs, multiplier, quality, x, y, scale]);

  return { x: sx, y: sy, scale: ss };
}

export default function PlayerCinematicAtmosphere({ item, playerRef, onDynamicsChange }: Props) {
  const [quality, setQuality] = useState(1);
  const [startupStage, setStartupStage] = useState(0);

  const mood = useMemo(() => getMoodVector(item), [item]);

  const [palette, setPalette] = useState<AtmospherePalette>(DEFAULT_PALETTE);
  const paletteRef = useRef<AtmospherePalette>(DEFAULT_PALETTE);
  const targetPaletteRef = useRef<AtmospherePalette>(DEFAULT_PALETTE);

  const [audio, setAudio] = useState<AudioMetrics>({
    bass: 0.12,
    loudness: 0.11,
    quiet: 0.74,
    peak: 0,
    energy: 0.16,
  });

  const [spotlight, setSpotlight] = useState({ x: 50, y: 42 });
  const moodIntensityRef = useRef(mood.intensity);

  const cssPalette = useMemo(
    () => ({
      deep: rgbToCss(palette.deep),
      accent: rgbToCss(palette.accent),
      highlight: rgbToCss(palette.highlight),
      shadow: rgbToCss(palette.shadow),
      ambient: rgbToCss(palette.ambient),
    }),
    [palette]
  );

  const farDrift = useDriftMotion(0.75, 6800, audio.energy, quality);
  const midDrift = useDriftMotion(1, 5600, audio.energy, quality);
  const nearDrift = useDriftMotion(1.25, 4200, audio.energy + audio.bass * 0.45, quality);
  const particleDrift = useDriftMotion(1.6, 2900, audio.energy + audio.peak * 0.6, quality);

  useEffect(() => {
    moodIntensityRef.current = mood.intensity;
  }, [mood.intensity]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const deviceMemory =
      (navigator as NavigatorWithDeviceMemory).deviceMemory || DEFAULT_DEVICE_MEMORY_GB;
    const lowEndDevice =
      (navigator.hardwareConcurrency || DEFAULT_DEVICE_MEMORY_GB) <= 4 || deviceMemory <= 4;
    const isMobile = window.innerWidth < 768;

    const q = media.matches ? 0.45 : lowEndDevice ? 0.62 : isMobile ? 0.78 : 1;
    setQuality(q);
  }, []);

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const dominants = await sampleBackdropDominants(
          getTMDBImageUrl(item.backdrop_path || item.poster_path, 'w780')
        );
        if (!mounted) return;

        const aiPalette = buildAIPalette(item, dominants);
        paletteRef.current = aiPalette;
        targetPaletteRef.current = aiPalette;
        setPalette(aiPalette);
      } catch {
        const fallback = buildAIPalette(item, [DEFAULT_PALETTE.accent, DEFAULT_PALETTE.highlight]);
        paletteRef.current = fallback;
        targetPaletteRef.current = fallback;
        setPalette(fallback);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [item]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      targetPaletteRef.current = evolvePalette(targetPaletteRef.current, mood.intensity);
    }, 7600);

    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const t = 1 - Math.exp(-(dt / 1000) * 1.1);

      const current = paletteRef.current;
      const target = targetPaletteRef.current;
      const next: AtmospherePalette = {
        deep: mixRgb(current.deep, target.deep, t),
        accent: mixRgb(current.accent, target.accent, t),
        highlight: mixRgb(current.highlight, target.highlight, t),
        shadow: mixRgb(current.shadow, target.shadow, t),
        ambient: mixRgb(current.ambient, target.ambient, t),
      };

      paletteRef.current = next;
      setPalette(next);

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);

    return () => {
      window.clearInterval(timer);
      cancelAnimationFrame(raf);
    };
  }, [mood.intensity]);

  useEffect(() => {
    const stages = [150, 550, 920, 1380, 1850, 2300, 2780, 3300];
    const timers = stages.map((ms, index) =>
      window.setTimeout(() => setStartupStage(index + 1), ms)
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useEffect(() => {
    let raf = 0;
    let audioContext: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let sourceNode: MediaElementAudioSourceNode | null = null;
    let cleanupUnlockListeners: (() => void) | null = null;

    const frequencyData = new Uint8Array(256);

    const decay = { bass: 0.16, loudness: 0.12, peak: 0.14 };
    let smooth = { bass: 0.12, loudness: 0.11, peak: 0 };
    let fallbackPhase = 0;
    let fallbackTarget = 0.2;

    const update = () => {
      if (!analyser) {
        fallbackPhase += 0.015 + moodIntensityRef.current * 0.01;
        if (Math.random() < 0.03) {
          fallbackTarget = clamp(0.12 + moodIntensityRef.current * 0.55 + Math.random() * 0.24, 0.08, 0.9);
        }

        smooth.bass = lerp(smooth.bass, fallbackTarget * (0.7 + Math.sin(fallbackPhase) * 0.15), decay.bass);
        smooth.loudness = lerp(smooth.loudness, fallbackTarget * (0.78 + Math.sin(fallbackPhase * 0.62) * 0.1), decay.loudness);
        smooth.peak = Math.max(0, smooth.loudness - smooth.bass * 0.82);
      } else {
        analyser.getByteFrequencyData(frequencyData);

        const binCount = Math.max(analyser.frequencyBinCount, MIN_ANALYSER_BIN_COUNT);
        const bassBins = Math.max(2, Math.floor(binCount * BASS_FREQUENCY_RATIO));

        let bassSum = 0;
        for (let i = 0; i < bassBins; i++) bassSum += frequencyData[i];

        let loudnessSum = 0;
        for (let i = 0; i < binCount; i++) loudnessSum += frequencyData[i];

        const bassRaw = (bassSum / bassBins) * FFT_BYTE_NORMALIZATION_FACTOR;
        const loudRaw = (loudnessSum / binCount) * FFT_BYTE_NORMALIZATION_FACTOR;

        smooth.bass = lerp(smooth.bass, bassRaw, decay.bass);
        smooth.loudness = lerp(smooth.loudness, loudRaw, decay.loudness);
        smooth.peak = lerp(
          smooth.peak,
          Math.max(0, loudRaw - smooth.loudness * PEAK_THRESHOLD_RATIO) *
            PEAK_AMPLIFICATION_FACTOR,
          decay.peak
        );
      }

      const loudness = clamp(smooth.loudness, 0, 1);
      const bass = clamp(smooth.bass, 0, 1);
      const peak = clamp(smooth.peak, 0, 1);
      const quiet = clamp(1 - loudness * 1.6, 0, 1);
      const energy = clamp(
        bass * 0.56 + loudness * 0.32 + peak * 0.12 + moodIntensityRef.current * 0.14,
        0.05,
        1
      );

      setAudio({ bass, loudness, quiet, peak, energy });

      raf = requestAnimationFrame(update);
    };

    const connectIfPossible = async () => {
      try {
        const scopedMediaElements = playerRef.current
          ? Array.from(playerRef.current.querySelectorAll('video, audio'))
          : [];
        const mediaElements = (
          scopedMediaElements.length > 0
            ? scopedMediaElements
            : Array.from(document.querySelectorAll('video, audio'))
        ) as HTMLMediaElement[];
        const mediaElement = mediaElements.find((element) => !element.paused) || mediaElements[0];

        if (!mediaElement) {
          raf = requestAnimationFrame(update);
          return;
        }

        audioContext = new window.AudioContext();
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.84;

        try {
          sourceNode = audioContext.createMediaElementSource(mediaElement);
        } catch {
          analyser = null;
          raf = requestAnimationFrame(update);
          return;
        }
        sourceNode.connect(analyser);
        analyser.connect(audioContext.destination);

        if (audioContext.state === 'suspended') {
          const abortController = new AbortController();
          cleanupUnlockListeners = () => abortController.abort();

          const unlock = () => {
            audioContext
              ?.resume()
              .then(() => {
                abortController.abort();
              })
              .catch(() => null);
          };

          window.addEventListener('pointerdown', unlock, {
            once: true,
            signal: abortController.signal,
          });
          window.addEventListener('keydown', unlock, {
            once: true,
            signal: abortController.signal,
          });
        }

        raf = requestAnimationFrame(update);
      } catch {
        analyser = null;
        raf = requestAnimationFrame(update);
      }
    };

    connectIfPossible();

    return () => {
      cancelAnimationFrame(raf);
      cleanupUnlockListeners?.();
      try {
        sourceNode?.disconnect();
      } catch {}
      try {
        analyser?.disconnect();
      } catch {}
      audioContext?.close().catch(() => null);
    };
  }, []);

  useEffect(() => {
    onDynamicsChange?.({
      palette: cssPalette,
      audio,
      quality,
    });
  }, [audio, cssPalette, onDynamicsChange, quality]);

  useEffect(() => {
    const updateSpotlight = () => {
      const node = playerRef.current;
      if (!node) return;

      const rect = node.getBoundingClientRect();
      const x = ((rect.left + rect.width / 2) / window.innerWidth) * 100;
      const y = ((rect.top + rect.height / 2) / window.innerHeight) * 100;
      setSpotlight({ x: clamp(x, 12, 88), y: clamp(y, 16, 86) });
    };

    updateSpotlight();
    window.addEventListener('resize', updateSpotlight);

    const timer = window.setInterval(updateSpotlight, 1200);
    return () => {
      window.removeEventListener('resize', updateSpotlight);
      window.clearInterval(timer);
    };
  }, [playerRef]);

  const glowEnergy = clamp(audio.energy * 0.9 + audio.peak * 0.5, 0.08, 1);
  const calmness = clamp(audio.quiet * 0.85 + 0.15, 0.1, 1);

  const particleCount = Math.max(5, Math.round(14 * quality));

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden -z-10" aria-hidden="true">
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: startupStage >= 1 ? 1 : 0 }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        style={{
          background: `radial-gradient(120% 120% at 50% 50%, ${rgbToCss(palette.shadow, 0.55)} 0%, ${rgbToCss(palette.deep, 0.82)} 34%, rgba(3,5,11,0.98) 100%)`,
        }}
      />

      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: startupStage >= 4 ? 1 : 0 }}
        transition={{ duration: 1.3 }}
        style={{
          x: farDrift.x,
          y: farDrift.y,
          scale: farDrift.scale,
          filter: `blur(${Math.round(88 * quality)}px)`,
          background: `radial-gradient(62% 58% at 22% 26%, ${rgbToCss(palette.deep, 0.56 + glowEnergy * 0.08)} 0%, transparent 70%), radial-gradient(58% 60% at 80% 72%, ${rgbToCss(palette.shadow, 0.42 + glowEnergy * 0.06)} 0%, transparent 74%)`,
        }}
      />

      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: startupStage >= 3 ? 1 : 0 }}
        transition={{ duration: 1.1 }}
        style={{
          x: midDrift.x,
          y: midDrift.y,
          scale: midDrift.scale,
          filter: `blur(${Math.round(74 * quality)}px)`,
          background: `radial-gradient(44% 48% at 50% 34%, ${rgbToCss(palette.ambient, 0.22 + glowEnergy * 0.1)} 0%, transparent 72%), radial-gradient(34% 36% at 65% 58%, ${rgbToCss(palette.accent, 0.2 + audio.bass * 0.24)} 0%, transparent 70%)`,
        }}
      />

      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: startupStage >= 5 ? 1 : 0 }}
        transition={{ duration: 1.1 }}
        style={{
          x: nearDrift.x,
          y: nearDrift.y,
          scale: nearDrift.scale,
          filter: `blur(${Math.round(64 * quality)}px) saturate(${1 + glowEnergy * 0.16})`,
          background: `radial-gradient(28% 32% at 36% 46%, ${rgbToCss(palette.highlight, 0.15 + glowEnergy * 0.2)} 0%, transparent 68%), radial-gradient(26% 30% at 66% 46%, ${rgbToCss(palette.accent, 0.14 + audio.energy * 0.18)} 0%, transparent 70%)`,
        }}
      />

      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: startupStage >= 6 ? 1 : 0 }}
        transition={{ duration: 1.2 }}
        style={{
          background: `radial-gradient(42% 38% at ${spotlight.x}% ${spotlight.y}%, ${rgbToCss(palette.highlight, 0.08 + glowEnergy * 0.16)} 0%, transparent 76%)`,
          filter: `blur(${Math.round(55 * quality)}px)`,
        }}
      />

      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: startupStage >= 2 ? 1 : 0 }}
        transition={{ duration: 1.2 }}
        style={{
          opacity: 0.46 + glowEnergy * 0.18,
          background: `linear-gradient(120deg, ${rgbToCss(palette.shadow, 0.74)} 0%, ${rgbToCss(palette.accent, 0.24 + audio.energy * 0.12)} 50%, ${rgbToCss(palette.deep, 0.8)} 100%)`,
          transform: `translate3d(0, 0, 0) scale(${1 + (1 - calmness) * 0.025})`,
        }}
      />

      <motion.div
        className="absolute inset-0"
        style={{ x: particleDrift.x, y: particleDrift.y, scale: particleDrift.scale }}
      >
        {Array.from({ length: particleCount }).map((_, index) => {
          const size = 1 + (index % 3);
          const left = (index * 37) % 100;
          const top = (index * 23) % 100;
          const delay = (index % 8) * 0.4;

          return (
            <motion.span
              key={`particle-${index}`}
              className="absolute rounded-full"
              style={{
                width: `${size}px`,
                height: `${size}px`,
                left: `${left}%`,
                top: `${top}%`,
                background: rgbToCss(palette.highlight, 0.1 + audio.quiet * 0.06),
                boxShadow: `0 0 ${10 + audio.energy * 16}px ${rgbToCss(palette.highlight, 0.18)}`,
              }}
              animate={{
                y: [0, -24 - (index % 5) * 12, 0],
                opacity: [0.08, 0.35 + audio.energy * 0.28, 0.08],
                scale: [1, 1.2 + audio.bass * 0.5, 1],
              }}
              transition={{
                duration: 6 + (index % 6) * 0.9,
                repeat: Infinity,
                ease: 'easeInOut',
                delay,
              }}
            />
          );
        })}
      </motion.div>
    </div>
  );
}
