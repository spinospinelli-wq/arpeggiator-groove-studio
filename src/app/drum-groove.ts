export type DrumFillLength = 4 | 8 | 16;
export type DrumFillIntensity = 'light' | 'medium' | 'heavy';
export type DrumFillStyle = 'snare' | 'crash' | 'cowbell';
export type DrumMeter = '4/4' | '12/8';

export interface DrumFillEvent {
  step: number;
  instrument: DrumFillStyle;
}

export function isFillBoundary(measureIndex: number, length: DrumFillLength): boolean {
  return length > 0 && measureIndex >= 0 && (measureIndex + 1) % length === 0;
}

export function buildDrumFill(
  meter: DrumMeter,
  length: DrumFillLength,
  intensity: DrumFillIntensity,
  style: DrumFillStyle
): DrumFillEvent[] {
  const stepCount = meter === '12/8' ? 12 : 16;
  const sweepStart = intensity === 'light'
    ? (meter === '12/8' ? 9 : 12)
    : intensity === 'medium'
      ? (meter === '12/8' ? 6 : 8)
      : 0;

  const events: DrumFillEvent[] = [];
  for (let step = sweepStart; step < stepCount; step++) {
    const every = intensity === 'heavy' ? 1 : intensity === 'medium' ? 2 : 3;
    if ((step - sweepStart) % every === 0 || step === stepCount - 1) {
      events.push({ step, instrument: style === 'crash' && step === stepCount - 1 ? 'crash' : style });
    }
  }

  if (style === 'snare' && meter === '12/8') {
    events.push({ step: 11, instrument: 'crash' });
  } else if (style === 'snare') {
    events.push({ step: 15, instrument: 'crash' });
  }
  return events.filter((event, index, all) =>
    all.findIndex(candidate => candidate.step === event.step) === index
  );
}
