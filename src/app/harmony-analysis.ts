export type KeyMode = 'major' | 'minor';

export interface ParsedKey { tonic: string; tonicSemitone: number; mode: KeyMode; }
export interface HarmonyAnalysis {
  romanNumeral: string;
  secondaryDominant: string | null;
  relativeKey: string;
  accidentals: string;
  slashBassNotation: string | null;
}

const NOTE_SEMITONES: Record<string, number> = {
  C: 0, 'C#': 1, DB: 1, D: 2, 'D#': 3, EB: 3, E: 4, FB: 4,
  'E#': 5, F: 5, 'F#': 6, GB: 6, G: 7, 'G#': 8, AB: 8,
  A: 9, 'A#': 10, BB: 10, B: 11, CB: 11
};

const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'E♯', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

function canonicalNote(note: string): string {
  let result = note.trim().toUpperCase();
  if (result.length === 2 && result[1] === 'B') result = result[0] + 'B';
  return NOTE_SEMITONES[result] !== undefined ? result : result[0];
}

export function parseKey(key: string): ParsedKey {
  const match = key.trim().match(/^([A-Ga-g])([#b]?)(.*)$/);
  const base = (match?.[1] ?? 'C').toUpperCase();
  const accidental = match?.[2] ?? '';
  const tonic = canonicalNote(base + accidental);
  const remainder = (match?.[3] ?? '').trim().toLowerCase();
  const mode: KeyMode = /^(m|min|minor)$/i.test(remainder) ? 'minor' : 'major';
  return { tonic, tonicSemitone: NOTE_SEMITONES[tonic] ?? 0, mode };
}

export function formatKey(key: string): string {
  const parsed = parseKey(key);
  return `${formatDisplayNote(parsed.tonic)}${parsed.mode === 'minor' ? 'm' : ''}`;
}

function preferFlatNames(key: string): boolean {
  const parsed = parseKey(key);
  return ['F', 'BB', 'EB', 'AB', 'DB', 'GB', 'CB'].includes(parsed.tonic);
}

export function relativeKeyName(key: string): string {
  const parsed = parseKey(key);
  const semitone = parsed.mode === 'major'
    ? (parsed.tonicSemitone + 9) % 12
    : (parsed.tonicSemitone + 3) % 12;
  const names = preferFlatNames(key) ? FLAT_NAMES : SHARP_NAMES;
  return `${names[semitone]}${parsed.mode === 'major' ? 'm' : ''}`;
}

interface ChordParts { root: string; rootSemitone: number; quality: string; qualityCode: string; slashBass: string | null; }
const LETTER_INDEX: Record<string, number> = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
const ROMAN_DEGREES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const CHORD_QUALITY_INTERVALS: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '5': [0, 7],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  '9': [0, 4, 7, 10, 14],
  m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  add9: [0, 4, 7, 14],
  '7b9': [0, 4, 7, 10, 13],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  dim: [0, 3, 6, 9],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10]
};

function parseChordParts(chordSymbol: string): ChordParts {
  const match = chordSymbol.trim().match(/^([A-Ga-g][#b]?)(.*)$/);
  if (!match) return { root: 'C', rootSemitone: 0, quality: '', qualityCode: '', slashBass: null };
  const root = canonicalNote(match[1]);
  const remainder = match[2];
  const slashParts = remainder.split('/');
  const slashMatch = slashParts[1]?.match(/^([A-Ga-g][#b]?)/);
  const slashBass = slashMatch ? canonicalNote(slashMatch[1]) : null;
  const quality = (slashParts[0] ?? '').trim().toLowerCase().replaceAll('♭', 'b');
  const normalizedQuality = quality.startsWith('-') && quality.length > 1 ? 'm' + quality.slice(1) : quality;

  let qualityCode = normalizedQuality;
  if (['m', 'min', '-'].includes(quality)) qualityCode = 'm';
  else if (['m7', 'min7'].includes(quality)) qualityCode = 'm7';
  else if (['m6', 'min6'].includes(quality)) qualityCode = 'm6';
  else if (quality === '°' || quality === 'dim') qualityCode = 'dim';
  else if (quality === '°7' || quality === 'dim7') qualityCode = 'dim7';
  else if (['ø', 'ø7', 'm7b5', 'semidim', 'half-diminished7', 'half diminished7'].includes(quality)) qualityCode = 'm7b5';
  else if (['dom7b9', '7b9'].includes(quality)) qualityCode = '7b9';
  else if (['dom7', '7'].includes(quality)) qualityCode = '7';
  else if (quality === 'maj') qualityCode = '';

  return { root, rootSemitone: NOTE_SEMITONES[root] ?? 0, quality, qualityCode, slashBass };
}

export function formatBassSlash(bass: string): string {
  return formatDisplayNote(bass);
}

export function formatDisplayNote(note: string): string {
  return canonicalNote(note).replace('B', '♭').replace('#', '♯');
}

export function analyzeChordInKey(chordSymbol: string, key: string): HarmonyAnalysis {
  const keyData = parseKey(key);
  const chord = parseChordParts(chordSymbol);
  const degreeIntervals = keyData.mode === 'major'
    ? [0, 2, 4, 5, 7, 9, 11]
    : [0, 2, 3, 5, 7, 8, 10];
  const scaleDegree = (note: string, semitone: number): { index: number; accidental: string } => {
    const tonicLetter = keyData.tonic[0];
    const noteLetter = note[0];
    const index = (LETTER_INDEX[noteLetter] - LETTER_INDEX[tonicLetter] + 7) % 7;
    const expected = (keyData.tonicSemitone + degreeIntervals[index]) % 12;
    const delta = ((semitone - expected + 6) % 12) - 6;
    if (delta === 0) return { index, accidental: '' };
    if (delta === 1) return { index, accidental: '#' };
    if (delta === -1) return { index, accidental: 'b' };

    const closest = degreeIntervals
      .map((interval, degreeIndex) => ({ degreeIndex, distance: (((semitone - keyData.tonicSemitone - interval + 6) % 12) + 12) % 12 - 6 }))
      .sort((a, b) => Math.abs(a.distance) - Math.abs(b.distance))[0];
    return { index: closest.degreeIndex, accidental: closest.distance > 0 ? '#' : 'b' };
  };
  const quality = chord.qualityCode;
  const isMinor = ['m', 'm6', 'm7', 'm9', 'min', 'min6', 'min7'].includes(quality);
  const isDiminished = ['dim', 'dim7', 'm7b5', 'ø', 'ø7'].includes(quality);
  const suffix = quality === 'dim7' ? '°7'
    : quality === 'dim' ? '°'
      : quality === 'm7b5' ? 'ø7'
        : quality === 'maj7' ? 'maj7'
          : quality === 'maj9' ? 'maj9'
            : quality === 'm7' || quality === 'min7' ? '7'
              : quality === 'm9' ? '9'
                : quality === 'm6' || quality === 'min6' ? '6'
                  : quality === 'm' || quality === 'min' ? ''
                    : quality === '7b9' ? '7♭9'
                      : quality === 'dom7' || quality === '7' ? '7'
                        : ['6', '9', 'add9', 'sus2', 'sus4', '5'].includes(quality) ? quality
                          : '';
  const rootDegree = scaleDegree(chord.root, chord.rootSemitone);
  const rootRoman = ROMAN_DEGREES[rootDegree.index];
  const romanBase = `${rootDegree.accidental}${isMinor || isDiminished ? rootRoman.toLowerCase() : rootRoman}`;
  let romanNumeral = `${romanBase}${suffix}`;
  if (chord.slashBass) {
    const bassSemitone = NOTE_SEMITONES[chord.slashBass] ?? 0;
    const bassDegree = scaleDegree(chord.slashBass, bassSemitone);
    romanNumeral += `/${bassDegree.accidental}${bassDegree.index + 1}`;
  }
  let secondaryDominant: string | null = null;
  if (['7', 'dom7', '9', '7b9'].includes(chord.qualityCode)) {
    const targetSemitone = (chord.rootSemitone - 7 + 12) % 12;
    const targetRelative = (targetSemitone - keyData.tonicSemitone + 12) % 12;
    const targetDegree = degreeIntervals.indexOf(targetRelative);
    if (targetDegree >= 0) {
      const diatonicQuality = keyData.mode === 'major'
        ? ['', 'm', 'm', '', '', 'm', 'dim']
        : ['m', 'dim', '', 'm', 'm', '', ''];
      let targetName = keyData.mode === 'major'
        ? ROMAN_DEGREES[targetDegree]
        : ['i', 'ii', 'III', 'iv', 'v', 'VI', 'VII'][targetDegree];
      if (keyData.mode === 'major' && diatonicQuality[targetDegree] !== '') targetName = targetName.toLowerCase();
      secondaryDominant = `V/${targetName}`;
    }
  }

  const preferFlats = preferFlatNames(key) || chord.root.endsWith('B') || chord.slashBass?.endsWith('B') === true;
  const rootName = preferFlats ? FLAT_NAMES[chord.rootSemitone] : SHARP_NAMES[chord.rootSemitone];
  const accidentals = rootDegree.accidental === 'b' ? '♭' : rootDegree.accidental === '#' ? '♯' : '';

  return {
    romanNumeral,
    secondaryDominant,
    relativeKey: relativeKeyName(key),
    accidentals: accidentals ? `${rootName} ${accidentals}` : rootName,
    slashBassNotation: chord.slashBass ? formatBassSlash(chord.slashBass) : null
  };
}

export function getRomanNumeral(chordSymbol: string, key: string): string {
  return analyzeChordInKey(chordSymbol, key).romanNumeral;
}

export function buildBassVoicing(chordSymbol: string, _key: string, omitRoot: boolean): number[] {
  const parts = parseChordParts(chordSymbol);
  const qualityIntervals = parts.quality === '°'
    ? [0, 3, 6]
    : CHORD_QUALITY_INTERVALS[parts.qualityCode] ?? CHORD_QUALITY_INTERVALS[''];

  const rootMidi = 60 + parts.rootSemitone;
  if (!omitRoot) return qualityIntervals.map(interval => rootMidi + interval);

  const upper = qualityIntervals
    .filter(interval => interval !== 0)
    .map(interval => rootMidi + interval)
    .filter((midi, index, all) => all.indexOf(midi) === index);
  if (!parts.slashBass) return upper;

  const slashBassSemitone = NOTE_SEMITONES[parts.slashBass] ?? parts.rootSemitone;
  const slashBassMidi = 48 + slashBassSemitone;
  return slashBassSemitone === parts.rootSemitone ? upper : [slashBassMidi, ...upper];
}
