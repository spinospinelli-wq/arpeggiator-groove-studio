import type { DrumType } from './drum-mixer.component';

export type DrumFillLength = 4 | 8 | 16;
export type DrumFillIntensity = 'light' | 'medium' | 'heavy';
export type DrumFillStyle = 'snare' | 'crash' | 'cowbell';
export type DrumFillPattern = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type DrumMeter = '4/4' | '12/8';
export type DrumFillInstrument = DrumType;
export type DrumFillSlot = 'fill4' | 'fill8' | 'fill16';
export type DrumPatternSlot = 'standard' | DrumFillSlot;
export type DrumPatternSteps = Record<DrumType, boolean[]>;

export interface DrumFillPatternState {
  enabled: boolean;
  steps: DrumPatternSteps;
}

export type DrumFillPatternsMap = Record<DrumFillSlot, DrumFillPatternState>;

export const DRUM_TRACK_IDS: readonly DrumType[] = [
  'kick', 'snare', 'snareBrush', 'hihatClosed', 'hihatOpen', 'crash', 'cowbell'
];

export const DRUM_FILL_SLOTS: readonly DrumFillSlot[] = ['fill4', 'fill8', 'fill16'];

const FILL_INSTRUMENTS: readonly DrumFillInstrument[] = DRUM_TRACK_IDS;

export interface DrumFillEvent {
  step: number;
  instrument: DrumFillInstrument;
}

export function stepCountForMeter(meter: DrumMeter): number {
  return meter === '12/8' ? 12 : 16;
}

export function createEmptyPatternSteps(
  stepCount: number,
  trackIds: readonly DrumType[] = DRUM_TRACK_IDS
): DrumPatternSteps {
  const steps = {} as DrumPatternSteps;
  for (const id of trackIds) {
    steps[id] = Array(Math.max(0, stepCount)).fill(false) as boolean[];
  }
  return steps;
}

export function clonePatternSteps(
  steps: Partial<Record<DrumType, readonly boolean[]>>,
  stepCount: number,
  trackIds: readonly DrumType[] = DRUM_TRACK_IDS
): DrumPatternSteps {
  const cloned = createEmptyPatternSteps(stepCount, trackIds);
  for (const id of trackIds) {
    const source = steps[id];
    if (!source) continue;
    for (let i = 0; i < Math.min(stepCount, source.length); i++) {
      cloned[id][i] = Boolean(source[i]);
    }
  }
  return cloned;
}

export function fillEventsToStepMap(
  events: readonly DrumFillEvent[],
  stepCount: number,
  trackIds: readonly DrumType[] = DRUM_TRACK_IDS
): DrumPatternSteps {
  const steps = createEmptyPatternSteps(stepCount, trackIds);
  for (const event of events) {
    if (event.step >= 0 && event.step < stepCount && steps[event.instrument]) {
      steps[event.instrument][event.step] = true;
    }
  }
  return steps;
}

export function stepMapToFillEvents(
  steps: Partial<Record<DrumType, readonly boolean[]>>,
  stepCount: number
): DrumFillEvent[] {
  const events: DrumFillEvent[] = [];
  for (let step = 0; step < stepCount; step++) {
    for (const instrument of FILL_INSTRUMENTS) {
      if (steps[instrument]?.[step]) {
        events.push({ step, instrument });
      }
    }
  }
  return events;
}

export function resolveActivePatternSlot(
  measureIndex: number,
  fills: Record<DrumFillSlot, Pick<DrumFillPatternState, 'enabled'>>
): DrumPatternSlot {
  if (fills.fill16.enabled && isFillBoundary(measureIndex, 16)) return 'fill16';
  if (fills.fill8.enabled && isFillBoundary(measureIndex, 8)) return 'fill8';
  if (fills.fill4.enabled && isFillBoundary(measureIndex, 4)) return 'fill4';
  return 'standard';
}

export function isFillBoundary(measureIndex: number, length: DrumFillLength): boolean {
  return length > 0 && measureIndex >= 0 && (measureIndex + 1) % length === 0;
}

export function resolveFillLength(
  measureIndex: number,
  enabled4: boolean,
  enabled8: boolean,
  enabled16: boolean
): DrumFillLength | null {
  if (enabled16 && isFillBoundary(measureIndex, 16)) return 16;
  if (enabled8 && isFillBoundary(measureIndex, 8)) return 8;
  if (enabled4 && isFillBoundary(measureIndex, 4)) return 4;
  return null;
}

function buildPatternEvents(
  stepCount: number,
  tracks: Partial<Record<DrumFillInstrument, readonly number[]>>
): DrumFillEvent[] {
  const events: DrumFillEvent[] = [];
  for (let step = 0; step < stepCount; step++) {
    for (const instrument of FILL_INSTRUMENTS) {
      if (tracks[instrument]?.includes(step)) {
        events.push({ step, instrument });
      }
    }
  }
  return events;
}

export function buildDrumFill(meter: DrumMeter, pattern: DrumFillPattern): DrumFillEvent[] {
  if (pattern === 0) return [];
  if (meter === '12/8') {
    switch (pattern) {
      case 1:
        return buildPatternEvents(12, {
          kick: [0, 6],
          snare: [3, 6, 9, 10],
          snareBrush: [8],
          hihatClosed: [0, 1, 2, 3, 4, 5],
          crash: [11]
        });
      case 2:
        return buildPatternEvents(12, {
          kick: [0, 8],
          snare: [3, 7, 10],
          snareBrush: [9],
          hihatClosed: [0, 1, 2, 3, 4, 5, 6],
          crash: [11]
        });
      case 3:
        return buildPatternEvents(12, {
          kick: [0],
          snare: [3, 6, 9],
          snareBrush: [8, 10],
          hihatClosed: [0, 2, 3, 5],
          cowbell: [3],
          crash: [11]
        });
      case 4:
        return buildPatternEvents(12, {
          kick: [0, 6, 9],
          snare: [3, 7, 10],
          hihatClosed: [0, 1, 2, 3, 4, 5],
          crash: [11]
        });
      case 5:
        return buildPatternEvents(12, {
          kick: [0, 9],
          snare: [3, 6, 10],
          snareBrush: [4, 8],
          hihatClosed: [0, 1, 2, 3],
          crash: [11]
        });
      case 6:
        return buildPatternEvents(12, {
          kick: [0, 8],
          snare: [3, 6, 10],
          hihatClosed: [0, 1, 2, 4, 5],
          cowbell: [0, 3],
          crash: [11]
        });
      case 7:
        return buildPatternEvents(12, {
          kick: [0, 9],
          snare: [3, 6, 8],
          snareBrush: [5, 10],
          hihatClosed: [0, 1, 2, 3, 4],
          crash: [11]
        });
      default: return [];
    }
  }
  switch (pattern) {
    case 1:
      return buildPatternEvents(16, {
        kick: [0, 8],
        snare: [4, 12, 14],
        snareBrush: [13],
        hihatClosed: [0, 2, 4, 6, 8, 10],
        crash: [15]
      });
    case 2:
      return buildPatternEvents(16, {
        kick: [0, 8, 10, 13],
        snare: [4, 12, 14],
        hihatClosed: [0, 2, 4, 6, 8],
        crash: [15]
      });
    case 3:
      return buildPatternEvents(16, {
        kick: [0, 8],
        snare: [4, 10, 12, 14],
        snareBrush: [13],
        hihatClosed: [0, 2, 4, 6],
        cowbell: [8],
        crash: [15]
      });
    case 4:
      return buildPatternEvents(16, {
        kick: [0, 8, 12, 14],
        snare: [4, 10, 13],
        snareBrush: [11],
        hihatClosed: [0, 2, 4, 6],
        crash: [15]
      });
    case 5:
      return buildPatternEvents(16, {
        kick: [0, 8, 14],
        snare: [4, 13],
        snareBrush: [12],
        hihatClosed: [0, 2, 4, 6, 8, 10],
        crash: [15]
      });
    case 6:
      return buildPatternEvents(16, {
        kick: [0, 12],
        snare: [4, 10, 14],
        hihatClosed: [0, 2, 4],
        cowbell: [6, 8],
        crash: [15]
      });
    case 7:
      return buildPatternEvents(16, {
        kick: [0, 4, 8, 13],
        snare: [4, 12, 14],
        snareBrush: [11],
        hihatClosed: [0, 4, 8],
        hihatOpen: [2, 6],
        crash: [15]
      });
    default: return [];
  }
}

export function getBeatDurationSeconds(bpm: number): number {
  if (!Number.isFinite(bpm) || bpm <= 0) return 0;
  return 60 / bpm;
}
