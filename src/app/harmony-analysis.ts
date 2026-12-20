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

interface ChordParts { root: string; rootSemitone: number; qualityCode: string; slashBass: string | null; }

function parseChordParts(chordSymbol: string): ChordParts {
  const match = chordSymbol.trim().match(/^([A-Ga-g][#b]?)(.*)$/);
  if (!match) return { root: 'C', rootSemitone: 0, qualityCode: '', slashBass: null };
  const root = canonicalNote(match[1]);
  const remainder = match[2];
  const slashParts = remainder.split('/');
  const slashMatch = slashParts[1]?.match(/^([A-Ga-g][#b]?)/);
  const slashBass = slashMatch ? canonicalNote(slashMatch[1]) : null;
  const quality = (slashParts[0] ?? '').trim().toLowerCase();

  let qualityCode = quality;
  if (['m', 'min', '-'].includes(quality)) qualityCode = 'm';
  else if (['m7', 'min7'].includes(quality)) qualityCode = 'm7';
  else if (quality === '°' || quality === 'dim') qualityCode = 'dim';
  else if (quality === '°7' || quality === 'dim7') qualityCode = 'dim7';
  else if (['ø', 'ø7', 'm7b5', 'semidim'].includes(quality)) qualityCode = 'm7b5';
  else if (['dom7', '7'].includes(quality)) qualityCode = '7';
  else if (quality === 'maj') qualityCode = '';

  return { root, rootSemitone: NOTE_SEMITONES[root] ?? 0, qualityCode, slashBass };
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
  const majorNames = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const minorNames = ['i', 'ii', 'III', 'iv', 'v', 'VI', 'VII'];
  const diatonicQuality = keyData.mode === 'major'
    ? ['', 'm', 'm', '', '', 'm', 'dim']
    : ['m', 'dim', '', 'm', 'm', '', ''];
  const relative = (chord.rootSemitone - keyData.tonicSemitone + 12) % 12;
  const degreeIndex = degreeIntervals.indexOf(relative);
  let romanNumeral = '';

  if (degreeIndex >= 0) {
    let degree = keyData.mode === 'major' ? majorNames[degreeIndex] : minorNames[degreeIndex];
    if (keyData.mode === 'major') {
      if (diatonicQuality[degreeIndex] === 'm') degree = degree.toLowerCase();
      if (diatonicQuality[degreeIndex] === 'dim') degree = degree.toLowerCase() + '°';
    } else if (diatonicQuality[degreeIndex] === 'dim') {
      degree = degree.toLowerCase() + '°';
    }

    if (chord.qualityCode === 'dim7') degree = degree.replace('°', '') + '°7';
    else if (chord.qualityCode === 'm7b5') degree = degree.replace('°', '') + 'ø7';
    else if (chord.qualityCode === 'maj7') degree += 'maj7';
    else if (['m7', 'min7', '7', '9', 'm9', 'maj9', '6', 'm6', 'min6'].includes(chord.qualityCode)) {
      degree += chord.qualityCode.includes('maj') ? 'maj7' : chord.qualityCode.includes('m') && !chord.qualityCode.includes('maj') ? '7' : chord.qualityCode.endsWith('9') ? '9' : chord.qualityCode.endsWith('6') ? '6' : '7';
    }
    romanNumeral = degree;
  } else {
    romanNumeral = '—';
  }

  let secondaryDominant: string | null = null;
  if (['7', 'dom7', '9', '7b9'].includes(chord.qualityCode)) {
    const targetSemitone = (chord.rootSemitone - 7 + 12) % 12;
    const targetRelative = (targetSemitone - keyData.tonicSemitone + 12) % 12;
    const targetDegree = degreeIntervals.indexOf(targetRelative);
    if (targetDegree >= 0) {
      let targetName = keyData.mode === 'major'
        ? majorNames[targetDegree]
        : minorNames[targetDegree];
      if (keyData.mode === 'major' && diatonicQuality[targetDegree] !== '') {
        targetName = targetName.toLowerCase();
      }
      secondaryDominant = `V/${targetName}`;
    }
  }

  const preferFlats = preferFlatNames(key) || chord.root.endsWith('B') || chord.slashBass?.endsWith('B') === true;
  const rootName = preferFlats ? FLAT_NAMES[chord.rootSemitone] : SHARP_NAMES[chord.rootSemitone];
  let accidentals = '';
  if (degreeIndex < 0) {
    accidentals = relative > 6 ? `♭${7 - relative}` : `♯${relative}`;
  }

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

export function buildBassVoicing(chordSymbol: string, key: string, omitRoot: boolean): number[] {
  const parts = parseChordParts(chordSymbol);
  const keyData = parseKey(key);
  const qualityIntervals = parts.qualityCode === 'dim7'
    ? [0, 3, 6, 9]
    : parts.qualityCode === 'm7b5'
      ? [0, 3, 6, 10]
      : parts.qualityCode === 'dim'
        ? [0, 3, 6]
        : parts.qualityCode.includes('maj7')
          ? [0, 4, 7, 11]
          : parts.qualityCode.includes('m7') || parts.qualityCode.includes('min7')
            ? [0, 3, 7, 10]
            : parts.qualityCode === '7'
              ? [0, 4, 7, 10]
              : parts.qualityCode === 'm'
                ? [0, 3, 7]
                : [0, 4, 7];

  const rootMidi = 60 + parts.rootSemitone;
  if (!omitRoot) return qualityIntervals.map(interval => rootMidi + interval);

  const bassSemitone = parts.slashBass
    ? NOTE_SEMITONES[parts.slashBass] ?? parts.rootSemitone
    : keyData.tonicSemitone;
  const bassMidi = 48 + bassSemitone;
  const upper = qualityIntervals
    .filter(interval => interval !== 0)
    .map(interval => rootMidi + interval)
    .filter((midi, index, all) => midi !== bassMidi && all.indexOf(midi) === index);
  return [bassMidi, ...upper];
}
