export type DrumFillLength = 4 | 8 | 16;
export type DrumFillIntensity = 'light' | 'medium' | 'heavy';
export type DrumFillStyle = 'snare' | 'crash' | 'cowbell';
export type DrumFillPattern = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type DrumMeter = '4/4' | '12/8';
export type DrumFillInstrument = 'kick' | 'snare' | 'snareBrush' | 'crash' | 'cowbell';

export interface DrumFillEvent {
  step: number;
  instrument: DrumFillInstrument;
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

export function buildDrumFill(meter: DrumMeter, pattern: DrumFillPattern): DrumFillEvent[] {
  if (pattern === 0) return [];
  if (meter === '12/8') {
    switch (pattern) {
      case 1: return [{ step:6,instrument:'snare'},{step:8,instrument:'snareBrush'},{step:9,instrument:'snare'},{step:10,instrument:'snare'},{step:11,instrument:'crash'}];
      case 2: return [{ step:7,instrument:'snare'},{step:8,instrument:'kick'},{step:9,instrument:'snareBrush'},{step:10,instrument:'snare'},{step:11,instrument:'crash'}];
      case 3: return [{ step:3,instrument:'cowbell'},{step:6,instrument:'snare'},{step:9,instrument:'snare'},{step:10,instrument:'snareBrush'},{step:11,instrument:'crash'}];
      case 4: return [{ step:6,instrument:'kick'},{step:7,instrument:'snare'},{step:9,instrument:'kick'},{step:10,instrument:'snare'},{step:11,instrument:'crash'}];
      case 5: return [{ step:4,instrument:'snareBrush'},{step:6,instrument:'snare'},{step:8,instrument:'snareBrush'},{step:9,instrument:'kick'},{step:10,instrument:'snare'},{step:11,instrument:'crash'}];
      case 6: return [{ step:0,instrument:'cowbell'},{step:3,instrument:'cowbell'},{step:6,instrument:'snare'},{step:8,instrument:'kick'},{step:10,instrument:'snare'},{step:11,instrument:'crash'}];
      case 7: return [{ step:5,instrument:'snareBrush'},{step:6,instrument:'snare'},{step:8,instrument:'snare'},{step:9,instrument:'kick'},{step:10,instrument:'snareBrush'},{step:11,instrument:'crash'}];
      default: return [];
    }
  }
  switch (pattern) {
    case 1: return [{ step:12,instrument:'snare'},{step:13,instrument:'snareBrush'},{step:14,instrument:'snare'},{step:15,instrument:'crash'}];
    case 2: return [{ step:10,instrument:'kick'},{step:12,instrument:'snare'},{step:13,instrument:'kick'},{step:14,instrument:'snare'},{step:15,instrument:'crash'}];
    case 3: return [{ step:8,instrument:'cowbell'},{step:10,instrument:'snare'},{step:12,instrument:'snare'},{step:13,instrument:'snareBrush'},{step:14,instrument:'snare'},{step:15,instrument:'crash'}];
    case 4: return [{ step:8,instrument:'kick'},{step:10,instrument:'snare'},{step:12,instrument:'kick'},{step:13,instrument:'snare'},{step:14,instrument:'kick'},{step:15,instrument:'crash'}];
    case 5: return [{ step:12,instrument:'snareBrush'},{step:13,instrument:'snare'},{step:14,instrument:'kick'},{step:15,instrument:'crash'}];
    case 6: return [{ step:6,instrument:'cowbell'},{step:8,instrument:'cowbell'},{step:10,instrument:'snare'},{step:12,instrument:'kick'},{step:14,instrument:'snare'},{step:15,instrument:'crash'}];
    case 7: return [{ step:11,instrument:'snareBrush'},{step:12,instrument:'snare'},{step:13,instrument:'kick'},{step:14,instrument:'snare'},{step:15,instrument:'crash'}];
    default: return [];
  }
}

export function getBeatDurationSeconds(bpm: number): number {
  if (!Number.isFinite(bpm) || bpm <= 0) return 0;
  return 60 / bpm;
}
