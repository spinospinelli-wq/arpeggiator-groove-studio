import { DRUM_FILL_SLOTS, DRUM_TRACK_IDS, DrumFillSlot, stepCountForMeter } from './drum-groove';
import { DrumEffects, DrumTrack, DrumType } from './drum-mixer.component';
import { parseSongNotation, serializeSongNotation, SongMeasure } from './song-notation';

export interface SerializedDrumPattern {
  enabled: boolean;
  steps: Partial<Record<DrumType, boolean[]>>;
}

export type SerializedDrumFillPatterns = Partial<Record<DrumFillSlot, SerializedDrumPattern>>;

export const AGSONG_FORMAT = 'ArpeggiatorGrooveStudio';
export const AGSONG_VERSION = 1;
export type CounterDisplayMode = 'numbers' | 'pie';

export interface AgSongFile {
  format: typeof AGSONG_FORMAT;
  version: typeof AGSONG_VERSION;
  title: string;
  key: string;
  meter: '4/4' | '12/8';
  tempo: number;
  notation: {
    text: string;
    sections: ReturnType<typeof parseSongNotation>['measures'];
  };
  progression: string;
  drums: {
    enabled: boolean;
    tracks: DrumTrack[];
    fill?: {
      fill4Pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
      fill8Pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
      fill16Pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
    };
    patterns?: SerializedDrumFillPatterns;
  };
  mixer: {
    volume: number;
    playbackStyle: string;
    omitRoot?: boolean;
    counterDisplayMode: CounterDisplayMode;
  };
}

export interface AgSongState {
  title: string;
  key: string;
  meter: '4/4' | '12/8';
  tempo: number;
  notationText: string;
  drumsEnabled: boolean;
  drumTracks: DrumTrack[];
  volume: number;
  playbackStyle: string;
  omitRoot?: boolean;
  counterDisplayMode?: CounterDisplayMode;
  fill?: {
    fill4Pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
    fill8Pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
    fill16Pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  };
  drumFillPatterns?: SerializedDrumFillPatterns;
}

export interface SongFileResult {
  ok: true;
  value: AgSongFile;
  warnings: string[];
}

export interface SongFileError {
  ok: false;
  errors: string[];
}

export type SongFileParseResult = SongFileResult | SongFileError;

export function createAgSongFile(state: AgSongState): AgSongFile {
  const parsed = parseSongNotation(state.notationText);
  const structuredText = serializeSongNotation(parsed.measures);
  return {
    format: AGSONG_FORMAT,
    version: AGSONG_VERSION,
    title: state.title.trim() || 'Canzone senza titolo',
    key: state.key.trim() || 'C',
    meter: state.meter,
    tempo: Math.max(40, Math.min(240, Math.round(state.tempo))),
    notation: {
      text: structuredText,
      sections: parsed.measures
    },
    progression: structuredText,
    drums: {
      enabled: state.drumsEnabled,
      tracks: state.drumTracks.map(track => ({
        ...track,
        steps: [...track.steps],
        ...(track.effects ? { effects: { ...track.effects } } : {})
      })),
      ...(state.fill ? { fill: { ...state.fill } } : {}),
      ...(state.drumFillPatterns ? { patterns: cloneSerializedDrumFillPatterns(state.drumFillPatterns, state.meter) } : {})
    },
    mixer: {
      volume: state.volume,
      playbackStyle: state.playbackStyle,
      omitRoot: state.omitRoot === true,
      counterDisplayMode: state.counterDisplayMode === 'numbers' ? 'numbers' : 'pie'
    }
  };
}

export function serializeAgSong(state: AgSongState): string {
  return JSON.stringify(createAgSongFile(state), null, 2);
}

export function parseAgSongJson(source: string): SongFileParseResult {
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch (error) {
    return { ok: false, errors: [`JSON non valido: ${(error as Error).message}`] };
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['Il file deve contenere un oggetto JSON.'] };
  }

  const raw = data as Record<string, unknown>;
  const format = raw['format'];
  const version = raw['version'];
  const warnings: string[] = [];

  if (format !== undefined && format !== AGSONG_FORMAT) {
    return { ok: false, errors: ['Formato canzone non riconosciuto.'] };
  }
  if (version !== undefined && version !== AGSONG_VERSION) {
    warnings.push(`Versione ${String(version)} migrata alla versione supportata ${AGSONG_VERSION}.`);
  }

  const title = typeof raw['title'] === 'string' ? raw['title'] : 'Canzone senza titolo';
  const key = typeof raw['key'] === 'string' ? raw['key'] : 'C';
  const meter = raw['meter'] === '12/8' ? '12/8' : '4/4';
  const tempoValue = typeof raw['tempo'] === 'number' ? raw['tempo'] : 120;
  const tempo = Number.isFinite(tempoValue) ? Math.max(40, Math.min(240, Math.round(tempoValue))) : 120;

  if (typeof raw['tempo'] !== 'number') warnings.push('Tempo mancante o non valido: usato 120 BPM.');
  if (raw['meter'] !== '4/4' && raw['meter'] !== '12/8') warnings.push('Metro mancante o non valido: usato 4/4.');

  const notationRaw = raw['notation'];
  let notationText = '';
  let structuredMeasures: SongMeasure[] | null = null;
  let structuredErrors: string[] = [];

  if (notationRaw && typeof notationRaw === 'object' && !Array.isArray(notationRaw)) {
    const notationObject = notationRaw as Record<string, unknown>;
    if ('sections' in notationObject) {
      const parsedSections = parseStructuredMeasures(notationObject['sections']);
      structuredErrors = parsedSections.errors;
      if (parsedSections.measures.length) structuredMeasures = parsedSections.measures;
    }
    if (typeof notationObject['text'] === 'string') notationText = notationObject['text'];
  }

  if (!notationText && typeof raw['progression'] === 'string') notationText = raw['progression'];

  let authoritativeMeasures: SongMeasure[];
  if (structuredMeasures) {
    authoritativeMeasures = structuredMeasures;
    if (structuredErrors.length) warnings.push(...structuredErrors);
    const sectionsText = serializeSongNotation(structuredMeasures);
    if (notationText && notationText.trim() !== sectionsText.trim()) {
      warnings.push('notation.text differisce da notation.sections: sono state utilizzate le sezioni strutturate.');
    }
    notationText = sectionsText;
  } else {
    if (structuredErrors.length) return { ok: false, errors: structuredErrors };
    if (!notationText) return { ok: false, errors: ['La progressione, notation.text o notation.sections è obbligatoria.'] };
    authoritativeMeasures = parseSongNotation(notationText).measures;
  }

  const drumsRaw = raw['drums'] && typeof raw['drums'] === 'object' ? raw['drums'] as Record<string, unknown> : {};
  const enabled = typeof drumsRaw['enabled'] === 'boolean' ? drumsRaw['enabled'] : true;
  const rawTracks = Array.isArray(drumsRaw['tracks']) ? drumsRaw['tracks'] as unknown[] : [];
  if (!rawTracks.length) warnings.push('Nessuna traccia batteria salvata: saranno usati i valori predefiniti dell’app.');

  const tracks: DrumTrack[] = [];
  for (const candidate of rawTracks) {
    if (!candidate || typeof candidate !== 'object') continue;
    const track = candidate as Record<string, unknown>;
    if (typeof track['id'] !== 'string' || typeof track['name'] !== 'string') {
      warnings.push('Una traccia batteria non valida è stata ignorata.');
      continue;
    }
    if (!Array.isArray(track['steps'])) {
      warnings.push(`Passi non validi per ${track['name']}: usata una traccia vuota.`);
    }
    const steps = Array.isArray(track['steps'])
      ? track['steps'].map(step => Boolean(step)).slice(0, meter === '12/8' ? 12 : 16)
      : [];
    const expectedLength = meter === '12/8' ? 12 : 16;
    while (steps.length < expectedLength) steps.push(false);
    const effectsRaw = track['effects'] && typeof track['effects'] === 'object' && !Array.isArray(track['effects'])
      ? track['effects'] as Record<string, unknown>
      : null;
    let effects: DrumEffects | undefined;
    if (effectsRaw) {
      const preset = effectsRaw['reverbPreset'];
      effects = {
        wet: typeof effectsRaw['wet'] === 'number' && Number.isFinite(effectsRaw['wet'])
          ? Math.max(0, Math.min(100, Math.round(effectsRaw['wet']))) : 0,
        dry: typeof effectsRaw['dry'] === 'number' && Number.isFinite(effectsRaw['dry'])
          ? Math.max(0, Math.min(100, Math.round(effectsRaw['dry']))) : 100,
        decaySeconds: typeof effectsRaw['decaySeconds'] === 'number' && Number.isFinite(effectsRaw['decaySeconds'])
          ? Math.max(0.05, Math.min(3, effectsRaw['decaySeconds'])) : 0.2,
        reverbPreset: preset === 'hall' || preset === 'plate' ? preset : 'room'
      };
    }
    tracks.push({
      id: track['id'] as DrumTrack['id'],
      name: track['name'],
      steps,
      volume: typeof track['volume'] === 'number'
        ? Math.max(0, Math.min(100, Math.round(track['volume'])))
        : 50,
      muted: track['muted'] === true,
      ...(effects ? { effects } : {})
    });
  }

  const fillRaw = drumsRaw['fill'] && typeof drumsRaw['fill'] === 'object'
    ? drumsRaw['fill'] as Record<string, unknown>
    : null;
  const fill: {
    fill4Pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
    fill8Pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
    fill16Pattern: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  } | undefined = fillRaw ? {
    fill4Pattern: fillRaw['fill4Pattern'] === 0 || fillRaw['fill4Pattern'] === 1 || fillRaw['fill4Pattern'] === 2 || fillRaw['fill4Pattern'] === 3 || fillRaw['fill4Pattern'] === 4 || fillRaw['fill4Pattern'] === 5 || fillRaw['fill4Pattern'] === 6 || fillRaw['fill4Pattern'] === 7 ? fillRaw['fill4Pattern'] : 0,
    fill8Pattern: fillRaw['fill8Pattern'] === 0 || fillRaw['fill8Pattern'] === 1 || fillRaw['fill8Pattern'] === 2 || fillRaw['fill8Pattern'] === 3 || fillRaw['fill8Pattern'] === 4 || fillRaw['fill8Pattern'] === 5 || fillRaw['fill8Pattern'] === 6 || fillRaw['fill8Pattern'] === 7 ? fillRaw['fill8Pattern'] : 0,
    fill16Pattern: fillRaw['fill16Pattern'] === 0 || fillRaw['fill16Pattern'] === 1 || fillRaw['fill16Pattern'] === 2 || fillRaw['fill16Pattern'] === 3 || fillRaw['fill16Pattern'] === 4 || fillRaw['fill16Pattern'] === 5 || fillRaw['fill16Pattern'] === 6 || fillRaw['fill16Pattern'] === 7 ? fillRaw['fill16Pattern'] : 0
  } : undefined;

  const patterns = parseDrumFillPatterns(drumsRaw['patterns'], meter, warnings);

  const mixerRaw = raw['mixer'] && typeof raw['mixer'] === 'object'
    ? raw['mixer'] as Record<string, unknown>
    : {};
  const volume = typeof mixerRaw['volume'] === 'number'
    ? Math.max(0, Math.min(100, mixerRaw['volume']))
    : 80;
  const playbackStyle = typeof mixerRaw['playbackStyle'] === 'string'
    ? mixerRaw['playbackStyle']
    : 'block';
  const omitRoot = mixerRaw['omitRoot'] === true;
  const counterDisplayMode: CounterDisplayMode = mixerRaw['counterDisplayMode'] === 'numbers' ? 'numbers' : 'pie';

  return {
    ok: true,
    warnings,
    value: {
      format: AGSONG_FORMAT,
      version: AGSONG_VERSION,
      title,
      key,
      meter,
      tempo,
      notation: {
        text: notationText,
        sections: authoritativeMeasures
      },
      progression: notationText,
      drums: {
        enabled,
        tracks,
        ...(fill ? { fill } : {}),
        ...(patterns ? { patterns } : {})
      },
      mixer: {
        volume,
        playbackStyle,
        omitRoot,
        counterDisplayMode
      }
    }
  };
}

function parseStructuredMeasures(value: unknown): { measures: SongMeasure[]; errors: string[] } {
  if (!Array.isArray(value)) return { measures: [], errors: [] };

  const measures: SongMeasure[] = [];
  const errors: string[] = [];
  for (let index = 0; index < value.length; index++) {
    const candidate = value[index];
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      errors.push(`notazione.sections[${index}] deve essere un oggetto battuta.`);
      continue;
    }

    const rawMeasure = candidate as Record<string, unknown>;
    if (!Array.isArray(rawMeasure['chords']) || !rawMeasure['chords'].every(chord => typeof chord === 'string')) {
      errors.push(`notazione.sections[${index}].chords deve essere un array di stringhe.`);
      continue;
    }

    const chords = (rawMeasure['chords'] as string[]).map(chord => chord.trim()).filter(Boolean);
    if (!chords.length) {
      errors.push(`notazione.sections[${index}] non contiene accordi.`);
      continue;
    }

    const ending = rawMeasure['ending'];
    if (ending !== undefined && ending !== 1 && ending !== 2) {
      errors.push(`notazione.sections[${index}].ending deve essere 1 o 2.`);
      continue;
    }

    measures.push({
      chords,
      ...(typeof rawMeasure['sectionLabel'] === 'string' && rawMeasure['sectionLabel'].trim()
        ? { sectionLabel: rawMeasure['sectionLabel'].trim().replace(/:$/, '') }
        : {}),
      ...(rawMeasure['repeatStart'] === true ? { repeatStart: true } : {}),
      ...(rawMeasure['repeatEnd'] === true ? { repeatEnd: true } : {}),
      ...(ending === 1 || ending === 2 ? { ending } : {})
    });
  }

  return { measures, errors };
}

function cloneSerializedDrumFillPatterns(
  patterns: SerializedDrumFillPatterns,
  meter: '4/4' | '12/8'
): SerializedDrumFillPatterns {
  const expectedLength = stepCountForMeter(meter);
  const cloned: SerializedDrumFillPatterns = {};
  for (const slot of DRUM_FILL_SLOTS) {
    const candidate = patterns[slot];
    if (!candidate) continue;
    const steps: Partial<Record<DrumType, boolean[]>> = {};
    for (const id of DRUM_TRACK_IDS) {
      const source = candidate.steps[id];
      if (!source) continue;
      const normalized = source.slice(0, expectedLength).map(step => Boolean(step));
      while (normalized.length < expectedLength) normalized.push(false);
      steps[id] = normalized;
    }
    cloned[slot] = { enabled: candidate.enabled === true, steps };
  }
  return cloned;
}

function parseDrumFillPatterns(
  rawPatterns: unknown,
  meter: '4/4' | '12/8',
  warnings: string[]
): SerializedDrumFillPatterns | undefined {
  if (rawPatterns === undefined) return undefined;
  if (!rawPatterns || typeof rawPatterns !== 'object' || Array.isArray(rawPatterns)) {
    warnings.push('drums.patterns non è valido: saranno usati i fill predefiniti.');
    return undefined;
  }

  const expectedLength = stepCountForMeter(meter);
  const record = rawPatterns as Record<string, unknown>;
  const parsed: SerializedDrumFillPatterns = {};

  for (const slot of DRUM_FILL_SLOTS) {
    if (!(slot in record) || record[slot] === undefined) continue;
    const candidate = record[slot];
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      warnings.push(`drums.patterns.${slot} non è valido ed è stato ignorato.`);
      continue;
    }

    const slotRaw = candidate as Record<string, unknown>;
    const enabled = typeof slotRaw['enabled'] === 'boolean' ? slotRaw['enabled'] : false;
    if (typeof slotRaw['enabled'] !== 'boolean') {
      warnings.push(`drums.patterns.${slot}.enabled mancante o non valido: impostato su false.`);
    }

    const stepsRaw = slotRaw['steps'];
    const steps: Partial<Record<DrumType, boolean[]>> = {};
    if (!stepsRaw || typeof stepsRaw !== 'object' || Array.isArray(stepsRaw)) {
      warnings.push(`drums.patterns.${slot}.steps non è valido: usati passi vuoti.`);
    } else {
      for (const [trackId, value] of Object.entries(stepsRaw as Record<string, unknown>)) {
        if (!(DRUM_TRACK_IDS as readonly string[]).includes(trackId)) {
          warnings.push(`Traccia sconosciuta "${trackId}" in drums.patterns.${slot} ignorata.`);
          continue;
        }
        if (!Array.isArray(value)) {
          warnings.push(`Passi non validi per "${trackId}" in drums.patterns.${slot}: ignorati.`);
          continue;
        }
        const normalized = value.slice(0, expectedLength).map(step => Boolean(step));
        while (normalized.length < expectedLength) normalized.push(false);
        steps[trackId as DrumType] = normalized;
      }
    }

    parsed[slot] = { enabled, steps };
  }

  return Object.keys(parsed).length ? parsed : undefined;
}

export function fileNameForTitle(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'canzone';
  return `${slug}.groove.json`;
}
