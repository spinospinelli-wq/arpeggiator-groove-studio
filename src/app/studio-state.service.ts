import { AgSongFile, CounterDisplayMode, parseAgSongJson, serializeAgSong, SerializedDrumFillPatterns } from './song-file';
import { computed, effect, Injectable, OnDestroy, signal } from '@angular/core';
import { DrumEffects, DrumTrack, DrumType, DrumMuteChange, DrumVolumeChange } from './drum-mixer.component';
import {
  buildDrumFill,
  createEmptyPatternSteps,
  DRUM_FILL_SLOTS,
  DRUM_TRACK_IDS,
  DrumFillEvent,
  DrumFillPattern,
  DrumFillPatternsMap,
  DrumFillSlot,
  DrumMeter,
  DrumPatternSlot,
  fillEventsToStepMap,
  getBeatDurationSeconds,
  resolveActivePatternSlot,
  stepCountForMeter,
  stepMapToFillEvents
} from './drum-groove';
import { adaptPatternStepsMap, DrumGroovePreset, stepsForDrumPreset, tracksForDrumPreset } from './drum-presets';
import { parseSongNotation } from './song-notation';
import { analyzeChordInKey, buildBassVoicing, formatDisplayNote, formatKey, parseKey } from './harmony-analysis';

export interface Preset { label: string; code: string; }
export interface Measure { chords: string[]; }

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0, 'B#': 0, 'C#': 1, DB: 1, D: 2, 'D#': 3, EB: 3, E: 4, FB: 4,
  F: 5, 'E#': 5, 'F#': 6, GB: 6, G: 7, 'G#': 8, AB: 8,
  A: 9, 'A#': 10, BB: 10, B: 11, CB: 11
};

const SHARP_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NOTES = ['C', 'DB', 'D', 'EB', 'E', 'F', 'GB', 'G', 'AB', 'A', 'BB', 'B'];

export interface ParsedChord {
  root: string;
  quality: string;
  qualityCode: string;
  slashBass: string | null;
  intervals: number[];
}

const CHORD_QUALITIES: Array<{ spellings: string[]; code: string; intervals: number[] }> = [
  { spellings: ['maj9'], code: 'maj9', intervals: [0, 4, 7, 11, 14] },
  { spellings: ['dom7b9', 'dom7♭9', '7b9', '7♭9'], code: '7b9', intervals: [0, 4, 7, 10, 13] },
  { spellings: ['m7b5', 'ø7', 'half-diminished7', 'half diminished7'], code: 'm7b5', intervals: [0, 3, 6, 10] },
  { spellings: ['min7', 'm7'], code: 'm7', intervals: [0, 3, 7, 10] },
  { spellings: ['maj7'], code: 'maj7', intervals: [0, 4, 7, 11] },
  { spellings: ['min6', 'm6'], code: 'm6', intervals: [0, 3, 7, 9] },
  { spellings: ['dim7', '°7'], code: 'dim7', intervals: [0, 3, 6, 9] },
  { spellings: ['sus4'], code: 'sus4', intervals: [0, 5, 7] },
  { spellings: ['sus2'], code: 'sus2', intervals: [0, 2, 7] },
  { spellings: ['add9'], code: 'add9', intervals: [0, 4, 7, 14] },
  { spellings: ['m9'], code: 'm9', intervals: [0, 3, 7, 10, 14] },
  { spellings: ['dom7', '7'], code: '7', intervals: [0, 4, 7, 10] },
  { spellings: ['dim'], code: 'dim', intervals: [0, 3, 6, 9] },
  { spellings: ['°'], code: 'dim', intervals: [0, 3, 6] },
  { spellings: ['semidim', 'ø'], code: 'm7b5', intervals: [0, 3, 6, 10] },
  { spellings: ['min', 'm', '-'], code: 'm', intervals: [0, 3, 7] },
  { spellings: ['maj'], code: 'maj', intervals: [0, 4, 7] },
  { spellings: ['6'], code: '6', intervals: [0, 4, 7, 9] },
  { spellings: ['9'], code: '9', intervals: [0, 4, 7, 10, 14] },
  { spellings: ['5'], code: '5', intervals: [0, 7] },
  { spellings: [''], code: '', intervals: [0, 4, 7] }
];

function canonicalNote(note: string): string {
  const upper = note.trim().toUpperCase();
  if (/^[A-G][#B]?$/.test(upper)) {
    if (upper.endsWith('B') && upper !== 'B') return upper === 'CB' ? 'B' : upper === 'DB' ? 'DB' : upper === 'EB' ? 'EB' : upper === 'GB' ? 'GB' : upper === 'AB' ? 'AB' : upper === 'BB' ? 'BB' : upper;
  }
  return upper;
}

export function parseChordSymbol(chordStr: string): ParsedChord {
  const trimmed = chordStr.trim();
  const match = trimmed.match(/^([A-Ga-g][#b]?)(.*)$/);
  if (!match) return { root: 'C', quality: '', qualityCode: '', slashBass: null, intervals: [0, 4, 7] };

  const root = canonicalNote(match[1]);
  const remainder = match[2].trim();
  const slashParts = remainder.split('/');
  const rawQuality = (slashParts[0] ?? '').trim();
  const slashBass = slashParts.length > 1 && slashParts[1]
    ? canonicalNote(slashParts[1].trim().match(/^([A-Ga-g][#b]?)/)?.[1] ?? slashParts[1].trim())
    : null;
  const qualityKey = rawQuality.toLowerCase().startsWith('-')
    ? 'm' + rawQuality.toLowerCase().slice(1)
    : rawQuality.toLowerCase();

  let matched = CHORD_QUALITIES.find(item => item.spellings.some(spelling => spelling.toLowerCase() === qualityKey));
  matched ??= CHORD_QUALITIES[CHORD_QUALITIES.length - 1];
  return { root, quality: rawQuality, qualityCode: matched.code, slashBass, intervals: matched.intervals };
}

export function getArpeggioNote(midiNotes: number[], pattern: string, step: number): number {
  const sorted = [...midiNotes].sort((a, b) => a - b);
  if (sorted.length === 0) return 60;
  switch (pattern) {
    case 'up': return sorted[step % sorted.length];
    case 'down': return sorted[sorted.length - 1 - (step % sorted.length)];
    case 'updown': {
      if (sorted.length <= 1) return sorted[0];
      const cycle = (sorted.length - 1) * 2;
      let index = step % cycle;
      if (index >= sorted.length) index = cycle - index;
      return sorted[index];
    }
    case 'random': return sorted[Math.floor(Math.random() * sorted.length)];
    case 'fingerpick': {
      const patternMap = [0, 2, 1, 2, 0, 1, 3 % sorted.length, 2];
      return sorted[patternMap[step % patternMap.length] % sorted.length];
    }
    default: return sorted[step % sorted.length];
  }
}

export function parseChord(chordStr: string, omitRootForFlatNinth = false): number[] {
  const parsed = parseChordSymbol(chordStr);
  const baseSemitone = NOTE_TO_SEMITONE[parsed.root] ?? 0;
  let baseMidi = 60 + baseSemitone;
  if (baseMidi < 53) baseMidi += 12;
  let notes = parsed.intervals.map(interval => baseMidi + interval);
  if (omitRootForFlatNinth && parsed.qualityCode === '7b9') notes = notes.slice(1);

  if (parsed.slashBass) {
    const bassMidi = 48 + (NOTE_TO_SEMITONE[parsed.slashBass] ?? 0);
    notes = [bassMidi, ...notes];
  }
  return notes;
}

export function transposeChord(chordStr: string, semitones: number): string {
  const parsed = parseChordSymbol(chordStr);
  const transposeNote = (note: string): string => {
    const from = NOTE_TO_SEMITONE[note] ?? 0;
    const to = ((from + semitones) % 12 + 12) % 12;
    return note.includes('B') && note !== 'B' ? FLAT_NOTES[to] : SHARP_NOTES[to];
  };
  return `${transposeNote(parsed.root)}${parsed.quality}${parsed.slashBass ? '/' + transposeNote(parsed.slashBass) : ''}`;
}

export function transposeChordSymbol(chordStr: string, semitones: number): string {
  return transposeChord(chordStr, semitones);
}

export function parseMeasures(progression: string): Measure[] {
  return progression.split('|').map(value => value.trim()).filter(Boolean).map(value => ({
    chords: value.split(/\s+/).filter(Boolean)
  }));
}

export function midiNoteName(midi: number, preferFlat = false, unicode = false): string {
  const semitone = ((midi % 12) + 12) % 12;
  if (preferFlat) {
    const flats = unicode
      ? ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']
      : ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
    return flats[semitone];
  }
  const sharps = unicode
    ? ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
    : SHARP_NOTES;
  return sharps[semitone];
}

export function midiNoteNames(midiNotes: number[], preferFlat?: boolean, unicode?: boolean): string[];
export function midiNoteNames(noteName: string): number[];
export function midiNoteNames(input: number[] | string, preferFlat = false, unicode = false): string[] | number[] {
  if (Array.isArray(input)) {
    return [...new Set(input.map(midi => midiNoteName(midi, preferFlat, unicode)))];
  }
  const semitone = NOTE_TO_SEMITONE[input.trim().toUpperCase()] ?? 0;
  return [60 + semitone];
}

export function chordUsesFlats(chordSymbol: string): boolean {
  const parsed = parseChordSymbol(chordSymbol);
  const rootUsesFlat = /b/i.test(parsed.root) && parsed.root.toUpperCase() !== 'B';
  const slashUsesFlat = parsed.slashBass
    ? parsed.slashBass.includes('B') && parsed.slashBass !== 'B'
    : false;
  return rootUsesFlat || slashUsesFlat;
}

export interface RecentSession {
  id: string;
  savedAt: string;
  title: string;
  song: AgSongFile;
}

const FILL_SETTINGS_STORAGE_KEY = 'agsong.drum-fills.v1';
const DRUM_PATTERNS_STORAGE_KEY = 'agsong.drum-patterns.v1';

function buildDefaultFillSlots(
  meter: DrumMeter,
  fill4Pattern: DrumFillPattern,
  fill8Pattern: DrumFillPattern,
  fill16Pattern: DrumFillPattern
): DrumFillPatternsMap {
  const stepCount = stepCountForMeter(meter);
  return {
    fill4: {
      enabled: fill4Pattern !== 0,
      steps: fillEventsToStepMap(buildDrumFill(meter, fill4Pattern !== 0 ? fill4Pattern : 1), stepCount)
    },
    fill8: {
      enabled: fill8Pattern !== 0,
      steps: fillEventsToStepMap(buildDrumFill(meter, fill8Pattern !== 0 ? fill8Pattern : 2), stepCount)
    },
    fill16: {
      enabled: fill16Pattern !== 0,
      steps: fillEventsToStepMap(buildDrumFill(meter, fill16Pattern !== 0 ? fill16Pattern : 3), stepCount)
    }
  };
}

function loadDrumFillSlots(
  meter: DrumMeter,
  fill4Pattern: DrumFillPattern,
  fill8Pattern: DrumFillPattern,
  fill16Pattern: DrumFillPattern
): DrumFillPatternsMap {
  const defaults = buildDefaultFillSlots(meter, fill4Pattern, fill8Pattern, fill16Pattern);
  const stepCount = stepCountForMeter(meter);
  try {
    if (typeof localStorage === 'undefined') return defaults;
    const raw = JSON.parse(localStorage.getItem(DRUM_PATTERNS_STORAGE_KEY) ?? 'null') as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaults;

    const loaded: DrumFillPatternsMap = { ...defaults };
    for (const slot of DRUM_FILL_SLOTS) {
      const candidate = raw[slot];
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
      const entry = candidate as Record<string, unknown>;
      const rawSteps = entry['steps'];
      if (!rawSteps || typeof rawSteps !== 'object' || Array.isArray(rawSteps)) continue;
      const stepsInput: Partial<Record<DrumType, boolean[]>> = {};
      for (const id of DRUM_TRACK_IDS) {
        const trackSteps = (rawSteps as Record<string, unknown>)[id];
        if (Array.isArray(trackSteps)) stepsInput[id] = trackSteps.map(step => Boolean(step));
      }
      loaded[slot] = {
        enabled: typeof entry['enabled'] === 'boolean' ? entry['enabled'] : defaults[slot].enabled,
        steps: adaptPatternStepsMap(stepsInput, stepCount)
      };
    }
    return loaded;
  } catch {
    return defaults;
  }
}

function loadFillPattern(key: 'fill4Pattern' | 'fill8Pattern' | 'fill16Pattern', fallback: DrumFillPattern): DrumFillPattern {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const saved = JSON.parse(localStorage.getItem(FILL_SETTINGS_STORAGE_KEY) ?? '{}') as Record<string, unknown>;
    const value = saved[key];
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 7
      ? value as DrumFillPattern
      : fallback;
  } catch {
    return fallback;
  }
}

@Injectable({ providedIn: 'root' })
export class StudioStateService implements OnDestroy {
  chordProgressionStr = signal('F7 | F7 | F7 | F7 | Bb7 | Bb7 | F7 | F7 | C7 | Bb7 | F7 | C7 |');
  bpm = signal(120);
  timeSignature = signal<'4/4' | '12/8'>('4/4');
  subdivision = signal(8);
  playbackStyle = signal('block');
  simplifiedJazzVoicing = signal(false);
  omitChordRoot = signal(false);
    counterDisplayMode = signal<CounterDisplayMode>('pie');
  // Descriptive alias for saved/exported code and external callers.
  bassVoicingOmitRoot = this.omitChordRoot;
  waveform = signal<OscillatorType>('sawtooth');
  filterCutoff = signal(2500);
  gateLength = signal(80);
  volume = signal(80);
  drumsEnabled = signal(true);
  drumTracks = signal<DrumTrack[]>([
    { id: 'kick', name: 'Kick Drum', steps: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false], volume: 75, muted: false },
    { id: 'snare', name: 'Snare Drum', steps: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false], volume: 50, muted: false },
    { id: 'snareBrush', name: 'Brush Snare', steps: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false], volume: 42, muted: false },
    { id: 'hihatClosed', name: 'Closed Hi-Hat', steps: Array(16).fill(true), volume: 45, muted: false },
    { id: 'hihatOpen', name: 'Open Hi-Hat', steps: [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false], volume: 50, muted: false },
    { id: 'crash', name: 'Crash Cymbal', steps: [true, false, false, false, false, false, false, false, false, false, false, false, false, false, false, true], volume: 55, muted: false },
    { id: 'cowbell', name: 'Cowbell', steps: [false, false, false, false, false, false, false, false, false, false, false, false, false, false, false, false], volume: 48, muted: false }
  ]);
  // Independent fill pattern selection and editable turnaround-bar slots
  fill4Pattern = signal<DrumFillPattern>(loadFillPattern('fill4Pattern', 1));
  fill8Pattern = signal<DrumFillPattern>(loadFillPattern('fill8Pattern', 0));
  fill16Pattern = signal<DrumFillPattern>(loadFillPattern('fill16Pattern', 0));
  activeDrumPatternSlot = signal<DrumPatternSlot>('standard');
  drumFillSlots = signal<DrumFillPatternsMap>(
    loadDrumFillSlots(this.timeSignature(), this.fill4Pattern(), this.fill8Pattern(), this.fill16Pattern())
  );
  private baselineSlotSteps = new Map<DrumPatternSlot, string>();
  dirtyDrumPatternSlots = signal<Record<DrumPatternSlot, boolean>>({
    standard: false, fill4: false, fill8: false, fill16: false
  });

  isPlaying = signal(false);
  currentMeasureIndex = signal(0);
  currentChordInMeasureIndex = signal(0);
  currentStep = signal(0);
  activeMidiNotes = signal<number[]>([]);
  highlightedNote = signal<number | null>(null);
  currentBarCount = signal(0);

  title = signal('Canzone senza titolo');
  key = signal('C');
  recentSessions = signal<RecentSession[]>(this.loadRecentSessions());

  presets: Preset[] = [
    { label: 'Blues in F', code: 'F7 | F7 | F7 | F7 | Bb7 | Bb7 | F7 | F7 | C7 | Bb7 | F7 | C7 |' },
    { label: 'Pop Standard', code: 'C | Am | F | G G7' },
    { label: 'Jazz ii-V-I', code: 'Dm7 G7 | Cmaj7 | Dm7 G7 | Cmaj7' },
    { label: 'Quick Turnaround', code: 'C Am | F G | C Am | F G7' },
    { label: 'Un giorno credi', code: 'C | G | Edim | Dmin | G7 | Am Am7 | D7 | G G9' }
  ];

  parsedMeasures = computed(() => parseMeasures(this.chordProgressionStr()));
  songMeasures = computed(() => parseSongNotation(this.chordProgressionStr()).measures);
  expandedMeasures = computed(() => parseSongNotation(this.chordProgressionStr()).expandedMeasures);
  parsedChordSymbols = computed(() => {
    const symbols = this.parsedMeasures().flatMap(measure => measure.chords);
    return [...new Set(symbols)].map(symbol => ({ symbol, parsed: parseChordSymbol(symbol) }));
  });
  harmonyAnalysis = computed(() => this.parsedChordSymbols().map(item => ({
    symbol: item.symbol,
    analysis: analyzeChordInKey(item.symbol, this.key()),
    notes: this.chordNoteDisplay(item.symbol)
  })));
  activeChordHarmony = computed(() => {
    const measures = this.expandedMeasures();
    if (!measures.length) return null;
    const measureIndex = this.isPlaying()
      ? this.currentMeasureIndex() % measures.length
      : 0;
    const measure = measures[measureIndex];
    if (!measure.chords.length) return null;
    const chordIndex = this.isPlaying()
      ? this.currentChordInMeasureIndex() % measure.chords.length
      : 0;
    const symbol = measure.chords[chordIndex];
    return { symbol, ...analyzeChordInKey(symbol, this.key()) };
  });

  meterStepCount = computed(() => this.timeSignature() === '12/8' ? 12 : 16);
  activeChordDisplay = computed(() => {
    if (!this.isPlaying()) return 'Pronto';
    const measures = this.expandedMeasures();
    if (!measures.length) return '-';
    const measure = measures[this.currentMeasureIndex() % measures.length];
    return measure.chords[this.currentChordInMeasureIndex() % measure.chords.length] ?? '-';
  });
  currentFourBarCount = computed(() => this.currentBarCount() > 0
    ? ((this.currentBarCount() - 1) % 4) + 1
    : 1);
  currentBeat = computed(() => {
    const ticksPerMeasure = this.timeSignature() === '12/8' ? 24 : 16;
    return Math.floor((this.currentStep() % ticksPerMeasure) / (ticksPerMeasure / 4)) + 1;
  });
  currentDrumStep = computed(() => {
    const ticksPerMeasure = this.timeSignature() === '12/8' ? 24 : 16;
    const ticksPerStep = ticksPerMeasure / this.meterStepCount();
    return Math.floor(this.currentStep() / ticksPerStep) % this.meterStepCount();
  });
  displayedDrumPatternSlot = computed<DrumPatternSlot>(() => (
    this.isPlaying() ? this.playingDrumPatternSlot() : this.activeDrumPatternSlot()
  ));
  activeDrumGridTracks = computed<DrumTrack[]>(() => {
    const slot = this.displayedDrumPatternSlot();
    const tracks = this.drumTracks();
    if (slot === 'standard') return tracks;
    const slotSteps = this.drumFillSlots()[slot].steps;
    return tracks.map(track => ({
      ...track,
      steps: slotSteps[track.id] ?? Array(this.meterStepCount()).fill(false)
    }));
  });
  playingDrumPatternSlot = computed<DrumPatternSlot>(() => {
    if (!this.isPlaying()) return 'standard';
    return resolveActivePatternSlot(Math.max(0, this.currentBarCount() - 1), this.drumFillSlots());
  });
  currentChordVoicingNames = computed(() => {
    const measures = this.expandedMeasures();
    if (!measures.length) return [];
    const measureIndex = this.isPlaying()
      ? this.currentMeasureIndex() % measures.length
      : 0;
    const measure = measures[measureIndex];
    if (!measure.chords.length) return [];
    const chordIndex = this.isPlaying()
      ? this.currentChordInMeasureIndex() % measure.chords.length
      : 0;
    const chordSymbol = measure.chords[chordIndex];
    const notes = this.isPlaying() && this.activeMidiNotes().length
      ? this.activeMidiNotes()
      : this.omitChordRoot()
        ? buildBassVoicing(chordSymbol, this.key(), true)
        : parseChord(chordSymbol, this.simplifiedJazzVoicing());
    return this.spellChordNotes(chordSymbol, notes);
  });

  currentChordOmittedRootName = computed(() => {
    const measures = this.expandedMeasures();
    if (!measures.length) return null;
    const measureIndex = this.isPlaying()
      ? this.currentMeasureIndex() % measures.length
      : 0;
    const measure = measures[measureIndex];
    if (!measure.chords.length) return null;
    const chordIndex = this.isPlaying()
      ? this.currentChordInMeasureIndex() % measure.chords.length
      : 0;
    const chord = parseChordSymbol(measure.chords[chordIndex]);
    if (!this.omitChordRoot() && !(this.simplifiedJazzVoicing() && chord.qualityCode === '7b9')) return null;
    const root = chord.root;
    const accidental = root.slice(1) === 'B' ? '♭' : root.slice(1) === '#' ? '♯' : '';
    return `${root[0]}${accidental}`;
  });

  private chordNoteDisplay(chordSymbol: string): string[] {
    const sourceNotes = parseChord(chordSymbol);
    const activeNotes = this.omitChordRoot()
      ? buildBassVoicing(chordSymbol, this.key(), true)
      : parseChord(chordSymbol, this.simplifiedJazzVoicing());
    const keySpelling = this.key();
    const parsedKey = parseKey(keySpelling);
    const flatKeyTonics = parsedKey.mode === 'major'
      ? ['F', 'BB', 'EB', 'AB', 'DB', 'GB', 'CB']
      : ['D', 'G', 'C', 'F', 'BB', 'EB', 'AB'];
    const preferFlat = /[b♭]/.test(keySpelling)
      ? true
      : /[#♯]/.test(keySpelling)
        ? false
        : flatKeyTonics.includes(parsedKey.tonic) || chordUsesFlats(chordSymbol);
    const activeClasses = new Set(activeNotes.map(note => ((note % 12) + 12) % 12));
    const activeNames = midiNoteNames(activeNotes, preferFlat, true);
    const omittedNames = midiNoteNames(
      sourceNotes.filter(note => !activeClasses.has(((note % 12) + 12) % 12)),
      preferFlat,
      true
    ).map(note => `(${note})`);
    return [...activeNames, ...omittedNames];
  }

  private spellChordNotes(chordSymbol: string, midiNotes: number[], preferFlat = chordUsesFlats(chordSymbol)): string[] {
    const chord = parseChordSymbol(chordSymbol);
    const rootSemitone = NOTE_TO_SEMITONE[chord.root] ?? 0;
    const rootLetterIndex = 'CDEFGAB'.indexOf(chord.root[0]);
    const naturalSemitones: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const chordDegrees: Record<number, number> = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5, 10: 6, 11: 6 };

    return [...new Set(midiNotes.map(midi => {
      const semitone = ((midi % 12) + 12) % 12;
      const interval = ((semitone - rootSemitone) % 12 + 12) % 12;
      const chordInterval = chord.intervals.find(value => value % 12 === interval);
      if (chordInterval === undefined || rootLetterIndex < 0) return midiNoteName(midi, preferFlat, true);

      const degree = chordDegrees[interval];
      const letter = 'CDEFGAB'[(rootLetterIndex + degree) % 7];
      const naturalSemitone = naturalSemitones[letter];
      const accidentalOffset = ((semitone - naturalSemitone + 6) % 12 + 12) % 12 - 6;
      const accidental = accidentalOffset > 0 ? '♯'.repeat(accidentalOffset) : '♭'.repeat(-accidentalOffset);
      return `${letter}${accidental}`;
    }))];
  }

  private audioCtx: AudioContext | null = null;
  private timerId: number | null = null;
  private previewImpulseBuffers = new Map<string, AudioBuffer>();
  private recoveryTimer: number | null = null;

  constructor() {
    this.snapshotAllPatternBaselines();
    effect(() => {
      this.title();
      this.key();
      this.chordProgressionStr();
      this.bpm();
      this.timeSignature();
      this.drumsEnabled();
      this.drumTracks();
      this.volume();
      this.playbackStyle();
      this.omitChordRoot();
        this.counterDisplayMode();
      this.fill4Pattern();
      this.fill8Pattern();
      this.fill16Pattern();
      this.drumFillSlots();
      this.persistFillPatterns();
    });
  }

  ngOnDestroy(): void {
    if (this.recoveryTimer !== null) window.clearTimeout(this.recoveryTimer);
    this.stopPlayback();
  }

  setTitle(title: string): void { this.title.set(title); }
  setKey(key: string): void { this.key.set(key.trim() || 'C'); }
  setKeyTonic(tonic: string): void {
    const parsed = parseKey(this.key());
    const normalized = tonic.replace('♭', 'b').replace('♯', '#');
    this.key.set(`${normalized}${parsed.mode === 'minor' ? 'm' : ''}`);
  }
  setKeyMode(mode: 'major' | 'minor'): void {
    const parsed = parseKey(this.key());
    this.key.set(`${parsed.tonic}${mode === 'minor' ? 'm' : ''}`);
  }
  keyMode = () => parseKey(this.key()).mode;
  keyTonic = () => formatDisplayNote(parseKey(this.key()).tonic);
  harmonyForChord = (chordSymbol: string) => analyzeChordInKey(chordSymbol, this.key());

  newSong(): void {
    this.stopPlayback();
    this.title.set('Canzone senza titolo');
    this.key.set('C');
    this.omitChordRoot.set(false);
    this.counterDisplayMode.set('pie');
    this.bpm.set(120);
    this.setTimeSignature('4/4');
    this.activeDrumPatternSlot.set('standard');
    this.chordProgressionStr.set('C | C | C | C');
  }

  applySongFile(song: AgSongFile): void {
    this.stopPlayback();
    this.title.set(song.title);
    this.key.set(song.key);
    this.bpm.set(song.tempo);
    this.setTimeSignature(song.meter);
    this.chordProgressionStr.set(song.notation.text);
    this.drumsEnabled.set(song.drums.enabled);
    this.volume.set(song.mixer.volume);
    if (['block', 'up', 'down', 'updown', 'random', 'fingerpick'].includes(song.mixer.playbackStyle)) {
      this.playbackStyle.set(song.mixer.playbackStyle);
    }
    if (song.drums.tracks.length) {
      this.drumTracks.set(this.normalizeDrumTracks(song.drums.tracks, song.meter));
    } else {
      this.drumTracks.set(this.normalizeDrumTracks(this.drumTracks(), song.meter));
    }
    if (song.drums.fill) {
      this.fill4Pattern.set(this.validFillPattern(song.drums.fill.fill4Pattern));
      this.fill8Pattern.set(this.validFillPattern(song.drums.fill.fill8Pattern ?? 0));
      this.fill16Pattern.set(this.validFillPattern(song.drums.fill.fill16Pattern ?? 0));
    }
    if (song.drums.patterns) {
      const defaults = buildDefaultFillSlots(song.meter, this.fill4Pattern(), this.fill8Pattern(), this.fill16Pattern());
      const stepCount = stepCountForMeter(song.meter);
      const nextSlots: DrumFillPatternsMap = { ...defaults };
      for (const slot of DRUM_FILL_SLOTS) {
        const saved = song.drums.patterns[slot];
        if (!saved) continue;
        nextSlots[slot] = {
          enabled: saved.enabled === true,
          steps: adaptPatternStepsMap(saved.steps, stepCount)
        };
      }
      this.drumFillSlots.set(nextSlots);
    } else if (song.drums.fill) {
      this.drumFillSlots.set(buildDefaultFillSlots(song.meter, this.fill4Pattern(), this.fill8Pattern(), this.fill16Pattern()));
    }
    this.activeDrumPatternSlot.set('standard');
    this.snapshotAllPatternBaselines();
    this.omitChordRoot.set(song.mixer.omitRoot === true);
    this.counterDisplayMode.set(song.mixer.counterDisplayMode === 'numbers' ? 'numbers' : 'pie');
  }

  parseAndApplySong(source: string): { ok: boolean; warnings: string[]; errors: string[] } {
    const result = parseAgSongJson(source);
    if (!result.ok) return { ok: false, warnings: [], errors: result.errors };
    this.applySongFile(result.value);
    return { ok: true, warnings: result.warnings, errors: [] };
  }

  createRecoverySnapshot(): AgSongFile {
    return JSON.parse(serializeAgSong({
      title: this.title(),
      key: this.key(),
      meter: this.timeSignature(),
      tempo: this.bpm(),
      notationText: this.chordProgressionStr(),
      drumsEnabled: this.drumsEnabled(),
      drumTracks: this.drumTracks(),
      volume: this.volume(),
      playbackStyle: this.playbackStyle(),
      omitRoot: this.omitChordRoot(),
        counterDisplayMode: this.counterDisplayMode(),
      fill: {
        fill4Pattern: this.fill4Pattern(),
        fill8Pattern: this.fill8Pattern(),
        fill16Pattern: this.fill16Pattern()
      },
      drumFillPatterns: this.serializeDrumFillSlots()
    })) as AgSongFile;
  }

  restoreRecentSession(session: RecentSession): void {
    this.applySongFile(session.song);
  }

  clearRecentSessions(): void {
    this.recentSessions.set([]);
    try { localStorage.removeItem('agsong.recent-sessions.v1'); } catch {}
  }

  private loadRecentSessions(): RecentSession[] {
    try {
      const stored = localStorage.getItem('agsong.recent-sessions.v1');
      if (!stored) return [];
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed.slice(0, 5) as RecentSession[] : [];
    } catch {
      return [];
    }
  }

  private scheduleRecovery(): void {
    if (typeof window === 'undefined') return;
    if (this.recoveryTimer !== null) window.clearTimeout(this.recoveryTimer);
    this.recoveryTimer = window.setTimeout(() => {
      const snapshot = this.createRecoverySnapshot();
      const next: RecentSession = {
        id: `${Date.now()}-${this.title()}`,
        savedAt: new Date().toISOString(),
        title: this.title(),
        song: snapshot
      };
      const recent = [next, ...this.recentSessions()].slice(0, 5);
      this.recentSessions.set(recent);
      try { localStorage.setItem('agsong.recent-sessions.v1', JSON.stringify(recent)); } catch {}
      this.recoveryTimer = null;
    }, 500);
  }

  private persistFillPatterns(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(FILL_SETTINGS_STORAGE_KEY, JSON.stringify({
        fill4Pattern: this.fill4Pattern(),
        fill8Pattern: this.fill8Pattern(),
        fill16Pattern: this.fill16Pattern()
      }));
      localStorage.setItem(DRUM_PATTERNS_STORAGE_KEY, JSON.stringify(this.serializeDrumFillSlots()));
    } catch {}
  }

  serializeDrumFillSlots(): SerializedDrumFillPatterns {
    const slots = this.drumFillSlots();
    const serialized: SerializedDrumFillPatterns = {};
    for (const slot of DRUM_FILL_SLOTS) {
      const steps: Partial<Record<DrumType, boolean[]>> = {};
      for (const id of DRUM_TRACK_IDS) {
        steps[id] = [...(slots[slot].steps[id] ?? [])];
      }
      serialized[slot] = { enabled: slots[slot].enabled, steps };
    }
    return serialized;
  }

  setTempo(value: number): void {
    if (!Number.isFinite(value)) return;
    this.bpm.set(Math.max(40, Math.min(240, Math.round(value))));
    this.resetTimerIfPlaying();
  }
  adjustTempo(delta: number): void { this.setTempo(this.bpm() + delta); }

  setChordProgression(value: string): void { this.chordProgressionStr.set(value); }

  setTimeSignature(timeSignature: '4/4' | '12/8'): void {
    if (this.timeSignature() === timeSignature) return;
    const oldCount = this.meterStepCount();
    const newCount = timeSignature === '12/8' ? 12 : 16;
    this.drumTracks.update(tracks => tracks.map(track => {
      const steps = Array(newCount).fill(false);
      track.steps.forEach((active, index) => { if (active) steps[Math.round(index * newCount / oldCount) % newCount] = true; });
      return { ...track, steps };
    }));
    this.drumFillSlots.update(slots => ({
      fill4: { ...slots.fill4, steps: adaptPatternStepsMap(slots.fill4.steps, newCount) },
      fill8: { ...slots.fill8, steps: adaptPatternStepsMap(slots.fill8.steps, newCount) },
      fill16: { ...slots.fill16, steps: adaptPatternStepsMap(slots.fill16.steps, newCount) }
    }));
    this.timeSignature.set(timeSignature);
    this.snapshotAllPatternBaselines();
    this.currentStep.set(0);
    this.resetTimerIfPlaying();
  }

  private resetTimerIfPlaying(): void {
    if (!this.isPlaying()) return;
    if (this.timerId !== null) clearInterval(this.timerId);
    this.timerId = window.setInterval(() => this.tick(), this.getTickIntervalMs());
  }

  togglePlay(): void { this.isPlaying() ? this.stopPlayback() : this.startPlayback(); }
  startPlayback(): void {
    this.activeDrumPatternSlot.set('standard');
    this.getAudioContext();
    this.isPlaying.set(true);
    this.currentStep.set(0);
    this.currentMeasureIndex.set(0);
    this.currentChordInMeasureIndex.set(0);
    this.currentBarCount.set(1);
    this.tick();
    this.timerId = window.setInterval(() => this.tick(), this.getTickIntervalMs());
  }
  stopPlayback(): void {
    this.isPlaying.set(false);
    if (this.timerId !== null) { clearInterval(this.timerId); this.timerId = null; }
    this.highlightedNote.set(null);
    this.currentBarCount.set(0);
  }

  private getTicksPerMeasure(): number { return this.timeSignature() === '12/8' ? 24 : 16; }
  private getTickIntervalMs(): number {
    const subdivisionsPerBeat = this.timeSignature() === '12/8' ? 6 : 4;
    return (60000 / this.bpm()) / subdivisionsPerBeat;
  }
  private getAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtxClass();
    }
    if (this.audioCtx.state === 'suspended') void this.audioCtx.resume();
    return this.audioCtx;
  }

  private tick(): void {
    const measures = this.expandedMeasures();
    if (!measures.length) return;
    const measureIndex = this.currentMeasureIndex() % measures.length;
    const measure = measures[measureIndex];
    const chords = measure.chords.length ? measure.chords : ['C'];
    const totalTicks = this.getTicksPerMeasure();
    const synthStride = this.subdivision() === 8 ? 2 : 1;
    const synthPositions = totalTicks / synthStride;
    const barStep = this.currentStep() % totalTicks;
    const synthPosition = Math.floor(barStep / synthStride);
    const isSynthTick = barStep % synthStride === 0;
    const chordIndex = Math.min(chords.length - 1, Math.floor(synthPosition * chords.length / synthPositions));
    this.currentChordInMeasureIndex.set(chordIndex);
    const midiNotes = this.omitChordRoot()
      ? buildBassVoicing(chords[chordIndex], this.key(), true)
      : parseChord(chords[chordIndex], this.simplifiedJazzVoicing());

    const ticksPerDrumStep = totalTicks / this.meterStepCount();
    const drumStep = Math.floor(barStep / ticksPerDrumStep);
    if (barStep % ticksPerDrumStep === 0) {
      // Data-driven playback: on a fill boundary bar, the active fill slot replaces the standard groove.
      const activeSlot = resolveActivePatternSlot(this.currentBarCount() - 1, this.drumFillSlots());
      const slotSteps = activeSlot === 'standard' ? null : this.drumFillSlots()[activeSlot].steps;
      this.drumTracks().forEach(track => {
        const active = slotSteps ? Boolean(slotSteps[track.id]?.[drumStep]) : track.steps[drumStep];
        if (!track.muted && active) this.playDrumSound(track.id);
      });
    }

    const style = this.playbackStyle();
    if (style === 'block') {
      if (isSynthTick) {
        let start = synthPosition;
        let end = synthPositions;
        for (let position = synthPosition - 1; position >= 0; position--) {
          if (Math.floor(position * chords.length / synthPositions) !== chordIndex) break;
          start = position;
        }
        for (let position = synthPosition + 1; position < synthPositions; position++) {
          if (Math.floor(position * chords.length / synthPositions) !== chordIndex) { end = position; break; }
        }
        if (barStep === start * synthStride) this.playSound(midiNotes, true, this.getTickIntervalMs() * (end - start) * synthStride * this.gateLength() / 100);
      }
    } else if (isSynthTick) {
      let chordStartPosition = 0;
      for (let position = 0; position <= synthPosition; position++) {
        if (Math.floor(position * chords.length / synthPositions) === chordIndex) { chordStartPosition = position; break; }
      }
      const stepInsideChord = synthPosition - chordStartPosition;
      const noteToPlay = getArpeggioNote(midiNotes, style, stepInsideChord);
      this.highlightedNote.set(noteToPlay);
      this.playSound(noteToPlay, false, this.getTickIntervalMs() * synthStride * this.gateLength() / 100);
    }

    let nextStep = this.currentStep() + 1;
    let nextMeasureIndex = measureIndex;
    if (nextStep >= totalTicks) {
      nextStep = 0;
      nextMeasureIndex = (measureIndex + 1) % measures.length;
      this.currentChordInMeasureIndex.set(0);
      this.currentBarCount.update(count => count + 1);
    }
    this.currentStep.set(nextStep);
    this.currentMeasureIndex.set(nextMeasureIndex);
  }

  private playDrumSound(type: DrumType): void {
    if (!this.drumsEnabled()) return;
    const ctx = this.getAudioContext();
    const now = ctx.currentTime;
    const track = this.drumTracks().find(item => item.id === type);
    if (track?.muted) return;
    const volume = ((track?.volume ?? 50) / 100) * (type === 'kick' ? 0.75 : 0.5);
    if (volume === 0) return;

    const beatDurationSeconds = getBeatDurationSeconds(this.bpm());
    const configuredDecay = track?.effects?.decaySeconds;

    if (type === 'kick') {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      const decay = configuredDecay ?? 0.15;
      osc.frequency.setValueAtTime(120, now); osc.frequency.exponentialRampToValueAtTime(25, now + 0.15);
      gain.gain.setValueAtTime(volume, now); gain.gain.exponentialRampToValueAtTime(0.001, now + decay);
      osc.connect(gain); this.connectDrumOutput(gain, track, ctx, now); osc.start(now); osc.stop(now + decay + 0.01);
      return;
    }

    const noiseDuration = Math.max(0.05, Math.min(5, configuredDecay ?? (type === 'crash' ? beatDurationSeconds : 0.2)));
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * noiseDuration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    if (type === 'cowbell') {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'square'; osc.frequency.setValueAtTime(540, now);
      const decay = configuredDecay ?? 0.12;
      gain.gain.setValueAtTime(volume * 0.45, now); gain.gain.exponentialRampToValueAtTime(0.001, now + decay);
      osc.connect(gain); this.connectDrumOutput(gain, track, ctx, now); osc.start(now); osc.stop(now + decay + 0.01);
      return;
    }
    filter.type = type === 'snare' || type === 'snareBrush' ? 'highpass' : 'bandpass';
    filter.frequency.value = type === 'snareBrush' ? 650 : type === 'snare' ? 1000 : type === 'crash' ? 5500 : 7000;
    const gain = ctx.createGain();
    if (type === 'crash') {
      const decay = configuredDecay ?? Math.min(beatDurationSeconds, 0.8);
      gain.gain.setValueAtTime(volume * 0.42, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + decay);
      noise.connect(filter);
      filter.connect(gain);
      this.connectDrumOutput(gain, track, ctx, now);
      noise.start(now);
      return;
    }

    const decay = configuredDecay ?? 0.2;
    gain.gain.setValueAtTime(volume * (type === 'snareBrush' ? 0.35 : 0.6), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + decay);
    noise.connect(filter); filter.connect(gain); this.connectDrumOutput(gain, track, ctx, now); noise.start(now);
  }

  private connectDrumOutput(gain: GainNode, track: DrumTrack | undefined, ctx: AudioContext, now: number): void {
    const effects = track?.effects;
    if (!effects) {
      gain.connect(ctx.destination);
      return;
    }

    const dry = ctx.createGain();
    dry.gain.setValueAtTime(effects.dry / 100, now);
    gain.connect(dry);
    dry.connect(ctx.destination);

    if (effects.wet > 0) {
      const convolver = ctx.createConvolver();
      const wet = ctx.createGain();
      const cacheKey = `${ctx.sampleRate}:${effects.reverbPreset}:${effects.decaySeconds}`;
      let impulse = this.previewImpulseBuffers.get(cacheKey);
      if (!impulse) {
        const presetScale = effects.reverbPreset === 'hall' ? 1.35 : effects.reverbPreset === 'plate' ? 0.78 : 1;
        const length = Math.max(1, Math.floor(ctx.sampleRate * Math.min(5, effects.decaySeconds * presetScale)));
        impulse = ctx.createBuffer(1, length, ctx.sampleRate);
        const samples = impulse.getChannelData(0);
        for (let index = 0; index < samples.length; index++) {
          const progress = index / Math.max(1, samples.length - 1);
          samples[index] = (Math.random() * 2 - 1) * Math.exp(-6 * progress);
        }
        this.previewImpulseBuffers.set(cacheKey, impulse);
      }
      convolver.buffer = impulse;
      wet.gain.setValueAtTime(effects.wet / 100, now);
      gain.connect(convolver);
      convolver.connect(wet);
      wet.connect(ctx.destination);
    }
  }

  private playSound(midiNotes: number | number[], block: boolean, durationMs: number): void {
    const ctx = this.getAudioContext();
    const now = ctx.currentTime;
    const duration = durationMs / 1000;
    const notes = Array.isArray(midiNotes) ? midiNotes : [midiNotes];
    notes.forEach(midi => {
      const osc = ctx.createOscillator(); const filter = ctx.createBiquadFilter(); const gain = ctx.createGain();
      osc.type = this.waveform(); osc.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), now);
      filter.type = 'lowpass'; filter.frequency.value = this.filterCutoff(); filter.Q.value = 2;
      gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime((this.volume() / 100) * 0.25 / (block ? notes.length : 1), now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.03, duration));
      osc.connect(filter); filter.connect(gain); gain.connect(ctx.destination); osc.start(now); osc.stop(now + duration + 0.1);
    });
  }

  isMainBeatStep(stepIndex: number): boolean {
    const mainBeatStride = this.timeSignature() === '12/8' ? 3 : 4;
    return stepIndex % mainBeatStride === 0;
  }

  setActiveDrumPatternSlot(slot: DrumPatternSlot): void {
    this.activeDrumPatternSlot.set(slot);
  }

  setFillSlotEnabled(slot: DrumFillSlot, enabled: boolean): void {
    this.drumFillSlots.update(slots => ({
      ...slots,
      [slot]: { ...slots[slot], enabled }
    }));
  }

  isDrumPatternDirty(slot: DrumPatternSlot): boolean {
    return this.dirtyDrumPatternSlots()[slot];
  }

  private slotStepsSignature(slot: DrumPatternSlot): string {
    if (slot === 'standard') {
      return JSON.stringify(Object.fromEntries(this.drumTracks().map(track => [track.id, track.steps])));
    }
    const steps = this.drumFillSlots()[slot].steps;
    return JSON.stringify(Object.fromEntries(DRUM_TRACK_IDS.map(id => [id, steps[id] ?? []])));
  }

  private snapshotPatternBaseline(slot: DrumPatternSlot): void {
    this.baselineSlotSteps.set(slot, this.slotStepsSignature(slot));
    this.dirtyDrumPatternSlots.update(state => state[slot] ? { ...state, [slot]: false } : state);
  }

  private snapshotAllPatternBaselines(): void {
    (['standard', 'fill4', 'fill8', 'fill16'] as const).forEach(slot => this.snapshotPatternBaseline(slot));
  }

  private refreshPatternDirty(slot: DrumPatternSlot): void {
    const dirty = this.slotStepsSignature(slot) !== this.baselineSlotSteps.get(slot);
    this.dirtyDrumPatternSlots.update(state => state[slot] === dirty ? state : { ...state, [slot]: dirty });
  }

  toggleDrums(): void { this.drumsEnabled.update(value => !value); }
  toggleDrumStep(trackId: DrumType, stepIndex: number): void {
    const slot = this.activeDrumPatternSlot();
    if (slot === 'standard') {
      this.drumTracks.update(tracks => tracks.map(track => track.id === trackId
        ? { ...track, steps: track.steps.map((step, index) => index === stepIndex ? !step : step) }
        : track));
      this.refreshPatternDirty('standard');
      return;
    }
    this.drumFillSlots.update(slots => {
      const current = slots[slot];
      const trackSteps = current.steps[trackId] ?? Array(this.meterStepCount()).fill(false);
      return {
        ...slots,
        [slot]: {
          ...current,
          steps: {
            ...current.steps,
            [trackId]: trackSteps.map((step, index) => index === stepIndex ? !step : step)
          }
        }
      };
    });
    this.refreshPatternDirty(slot);
  }
  clearDrums(): void {
    const slot = this.activeDrumPatternSlot();
    if (slot === 'standard') {
      this.drumTracks.update(tracks => tracks.map(track => ({ ...track, steps: Array(this.meterStepCount()).fill(false) })));
      this.refreshPatternDirty('standard');
      return;
    }
    this.drumFillSlots.update(slots => ({
      ...slots,
      [slot]: { ...slots[slot], steps: createEmptyPatternSteps(this.meterStepCount()) }
    }));
    this.refreshPatternDirty(slot);
  }
  setDrumVolume(change: DrumVolumeChange): void {
    this.drumTracks.update(tracks => tracks.map(track => track.id === change.id
      ? { ...track, volume: Math.max(0, Math.min(100, change.volume)) }
      : track));
  }
  setDrumMute(change: DrumMuteChange): void {
    this.drumTracks.update(tracks => tracks.map(track => track.id === change.id
      ? { ...track, muted: change.muted }
      : track));
  }

  setDrumEffects(id: DrumType, effects: DrumEffects): void {
    this.drumTracks.update(tracks => tracks.map(track => track.id === id
      ? { ...track, effects: { ...effects } }
      : track));
  }

  applyDrumPreset(preset: DrumGroovePreset): void {
    this.applyDrumPresetToSlot(preset, 'standard');
  }

  applyDrumPresetToSlot(preset: DrumGroovePreset, slot: DrumPatternSlot): void {
    if (slot === 'standard') {
      this.drumTracks.set(tracksForDrumPreset(preset, this.drumTracks(), this.timeSignature()));
      this.snapshotPatternBaseline('standard');
      return;
    }
    const nextSteps = stepsForDrumPreset(preset, this.timeSignature());
    this.drumFillSlots.update(slots => ({
      ...slots,
      [slot]: { ...slots[slot], steps: nextSteps }
    }));
    this.snapshotPatternBaseline(slot);
  }

  applyFillTemplateToSlot(pattern: DrumFillPattern, slot: DrumFillSlot): void {
    const valid = this.validFillPattern(pattern);
    if (slot === 'fill4') this.fill4Pattern.set(valid);
    else if (slot === 'fill8') this.fill8Pattern.set(valid);
    else this.fill16Pattern.set(valid);

    if (valid === 0) {
      this.setFillSlotEnabled(slot, false);
      return;
    }

    const seeded = fillEventsToStepMap(buildDrumFill(this.timeSignature(), valid), this.meterStepCount());
    this.drumFillSlots.update(slots => ({
      ...slots,
      [slot]: { enabled: true, steps: seeded }
    }));
    this.snapshotPatternBaseline(slot);
  }

  applyFillTemplateAsSteps(slot: DrumPatternSlot, pattern: DrumFillPattern): void {
    const valid = this.validFillPattern(pattern);
    if (slot !== 'standard') {
      this.applyFillTemplateToSlot(valid, slot);
      return;
    }
    if (valid === 0) return;
    const seeded = fillEventsToStepMap(buildDrumFill(this.timeSignature(), valid), this.meterStepCount());
    this.drumTracks.update(tracks => tracks.map(track => ({
      ...track,
      steps: [...(seeded[track.id] ?? Array(this.meterStepCount()).fill(false))]
    })));
    this.snapshotPatternBaseline('standard');
  }

  setFill4Pattern(pattern: number): void { this.applyFillTemplateToSlot(this.validFillPattern(pattern), 'fill4'); }
  setFill8Pattern(pattern: number): void { this.applyFillTemplateToSlot(this.validFillPattern(pattern), 'fill8'); }
  setFill16Pattern(pattern: number): void { this.applyFillTemplateToSlot(this.validFillPattern(pattern), 'fill16'); }

  private validFillPattern(pattern: number): DrumFillPattern {
    return pattern >= 0 && pattern <= 7 ? pattern as DrumFillPattern : 0;
  }

  getFillEvents(measureIndex: number): DrumFillEvent[] {
    const slot = resolveActivePatternSlot(measureIndex, this.drumFillSlots());
    if (slot === 'standard') return [];
    return stepMapToFillEvents(this.drumFillSlots()[slot].steps, this.meterStepCount());
  }

  private fillInstrumentMatchesTrack(instrument: DrumFillEvent['instrument'], trackId: DrumType): boolean {
    return instrument === 'snare' ? trackId === 'snare' : instrument === 'snareBrush' ? trackId === 'snareBrush' : trackId === instrument;
  }

  private normalizeDrumTracks(tracks: DrumTrack[], meter: '4/4' | '12/8'): DrumTrack[] {
    const expectedLength = meter === '12/8' ? 12 : 16;
    const defaults: DrumTrack[] = [
      { id: 'kick', name: 'Kick Drum', steps: Array(expectedLength).fill(false), volume: 75, muted: false },
      { id: 'snare', name: 'Snare Drum', steps: Array(expectedLength).fill(false), volume: 50, muted: false },
      { id: 'snareBrush', name: 'Brush Snare', steps: Array(expectedLength).fill(false), volume: 42, muted: false },
      { id: 'hihatClosed', name: 'Closed Hi-Hat', steps: Array(expectedLength).fill(false), volume: 45, muted: false },
      { id: 'hihatOpen', name: 'Open Hi-Hat', steps: Array(expectedLength).fill(false), volume: 50, muted: false },
      { id: 'crash', name: 'Crash Cymbal', steps: Array(expectedLength).fill(false), volume: 55, muted: false },
      { id: 'cowbell', name: 'Cowbell', steps: Array(expectedLength).fill(false), volume: 48, muted: false }
    ];
    return defaults.map(defaultTrack => {
      const saved = tracks.find(track => track.id === defaultTrack.id);
      if (!saved) return defaultTrack;
      const steps = Array(expectedLength).fill(false);
      saved.steps.forEach((active, index) => {
        if (active) steps[Math.round(index * expectedLength / Math.max(saved.steps.length, 1)) % expectedLength] = true;
      });
      return { ...defaultTrack, ...saved, steps, muted: saved.muted === true };
    });
  }
}
