import { computed, Injectable, OnDestroy, signal } from '@angular/core';
import { DrumTrack, DrumType, DrumVolumeChange } from './drum-mixer.component';

export interface Preset { label: string; code: string; }
export interface Measure { chords: string[]; }

const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0, 'B#': 0, 'C#': 1, DB: 1, D: 2, 'D#': 3, EB: 3, E: 4,
  'F#': 5, F: 5, 'E#': 5, GB: 6, G: 7, 'G#': 8, AB: 8,
  A: 9, 'A#': 10, BB: 10, B: 11, CB: 11
};

const CHORD_INTERVALS: Record<string, number[]> = {
  '': [0, 4, 7], maj: [0, 4, 7], m: [0, 3, 7], min: [0, 3, 7], '-': [0, 3, 7],
  '7': [0, 4, 7, 10], dom7: [0, 4, 7, 10], '7b9': [0, 4, 7, 10, 13],
  '7♭9': [0, 4, 7, 10, 13], dom7b9: [0, 4, 7, 10, 13], 'dom7♭9': [0, 4, 7, 10, 13],
  maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], min7: [0, 3, 7, 10],
  dim: [0, 3, 6], dim7: [0, 3, 6, 9], sus4: [0, 5, 7], sus2: [0, 2, 7], '5': [0, 7]
};

export function parseChord(chordStr: string, omitRootForFlatNinth = false): number[] {
  if (!chordStr) return [60, 64, 67];
  const match = chordStr.trim().match(/^([A-Ga-g][#b]?)(.*)$/);
  if (!match) return [60, 64, 67];
  const rootName = match[1].toUpperCase();
  const quality = match[2].trim().toLowerCase();
  const baseSemitone = NOTE_TO_SEMITONE[rootName] ?? 0;
  const intervals = CHORD_INTERVALS[quality] ?? [0, 4, 7];
  let baseMidi = 60 + baseSemitone;
  if (baseMidi < 53) baseMidi += 12;
  const notes = intervals.map(interval => baseMidi + interval);
  const isDominantFlatNinth = ['7b9', '7♭9', 'dom7b9', 'dom7♭9'].includes(quality);
  return omitRootForFlatNinth && isDominantFlatNinth ? notes.slice(1) : notes;
}

export function getArpeggioNote(midiNotes: number[], pattern: string, step: number): number {
  const sorted = [...midiNotes].sort((a, b) => a - b);
  if (sorted.length === 0) return 60;

  switch (pattern) {
    case 'up':
      return sorted[step % sorted.length];
    case 'down':
      return sorted[sorted.length - 1 - (step % sorted.length)];
    case 'updown': {
      if (sorted.length <= 1) return sorted[0];
      const cycle = (sorted.length - 1) * 2;
      let index = step % cycle;
      if (index >= sorted.length) index = cycle - index;
      return sorted[index];
    }
    case 'random':
      return sorted[Math.floor(Math.random() * sorted.length)];
    case 'fingerpick': {
      const patternMap = [0, 2, 1, 2, 0, 1, 3 % sorted.length, 2];
      return sorted[patternMap[step % patternMap.length] % sorted.length];
    }
    default:
      return sorted[step % sorted.length];
  }
}

export function parseMeasures(progression: string): Measure[] {
  return progression.split('|').map(value => value.trim()).filter(Boolean).map(value => ({
    chords: value.split(/\s+/).filter(Boolean)
  }));
}

@Injectable({ providedIn: 'root' })
export class StudioStateService implements OnDestroy {
  chordProgressionStr = signal('F | Bb | F | Eb7');
  bpm = signal(120);
  timeSignature = signal<'4/4' | '12/8'>('4/4');
  subdivision = signal(8);
  playbackStyle = signal('block');
  simplifiedJazzVoicing = signal(false);
  waveform = signal<OscillatorType>('sawtooth');
  filterCutoff = signal(2500);
  gateLength = signal(80);
  volume = signal(80);
  drumsEnabled = signal(true);
  drumTracks = signal<DrumTrack[]>([
    { id: 'kick', name: 'Kick Drum', steps: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false], volume: 75 },
    { id: 'snare', name: 'Snare Drum', steps: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false], volume: 50 },
    { id: 'hihatClosed', name: 'Closed Hi-Hat', steps: Array(16).fill(true), volume: 45 },
    { id: 'hihatOpen', name: 'Open Hi-Hat', steps: [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false], volume: 50 }
  ]);
  isPlaying = signal(false);
  currentMeasureIndex = signal(0);
  currentChordInMeasureIndex = signal(0);
  currentStep = signal(0);
  activeMidiNotes = signal<number[]>([]);
  highlightedNote = signal<number | null>(null);

  presets: Preset[] = [
    { label: 'Blues in F', code: 'F | Bb | F | Eb7' },
    { label: 'Pop Standard', code: 'C | Am | F | G G7' },
    { label: 'Jazz ii-V-I', code: 'Dm7 G7 | Cmaj7 | Dm7 G7 | Cmaj7' },
    { label: 'Quick Turnaround', code: 'C Am | F G | C Am | F G7' }
  ];

  parsedMeasures = computed(() => parseMeasures(this.chordProgressionStr()));
  meterStepCount = computed(() => this.timeSignature() === '12/8' ? 12 : 16);
  activeChordDisplay = computed(() => {
    if (!this.isPlaying()) return 'Pronto';
    const measures = this.parsedMeasures();
    if (!measures.length) return '-';
    const measure = measures[this.currentMeasureIndex() % measures.length];
    return measure.chords[this.currentChordInMeasureIndex() % measure.chords.length] ?? '-';
  });
  currentBeat = computed(() => {
    const ticksPerMeasure = this.timeSignature() === '12/8' ? 24 : 16;
    return Math.floor((this.currentStep() % ticksPerMeasure) / (ticksPerMeasure / 4)) + 1;
  });
  currentDrumStep = computed(() => {
    const ticksPerMeasure = this.timeSignature() === '12/8' ? 24 : 16;
    const ticksPerStep = ticksPerMeasure / this.meterStepCount();
    return Math.floor(this.currentStep() / ticksPerStep) % this.meterStepCount();
  });

  private audioCtx: AudioContext | null = null;
  private timerId: number | null = null;

  ngOnDestroy(): void { this.stopPlayback(); }

  setTempo(value: number): void {
    if (!Number.isFinite(value)) return;
    this.bpm.set(Math.max(40, Math.min(240, Math.round(value))));
    this.resetTimerIfPlaying();
  }
  adjustTempo(delta: number): void { this.setTempo(this.bpm() + delta); }

  setChordProgression(value: string): void { this.chordProgressionStr.set(value); }
  toggleDrums(): void { this.drumsEnabled.update(value => !value); }
  toggleDrumStep(trackId: DrumType, stepIndex: number): void {
    this.drumTracks.update(tracks => tracks.map(track => track.id === trackId
      ? { ...track, steps: track.steps.map((step, index) => index === stepIndex ? !step : step) }
      : track));
  }
  clearDrums(): void {
    this.drumTracks.update(tracks => tracks.map(track => ({ ...track, steps: Array(this.meterStepCount()).fill(false) })));
  }
  setDrumVolume(change: DrumVolumeChange): void {
    this.drumTracks.update(tracks => tracks.map(track => track.id === change.id
      ? { ...track, volume: Math.max(0, Math.min(100, change.volume)) }
      : track));
  }
  setTimeSignature(timeSignature: '4/4' | '12/8'): void {
    if (this.timeSignature() === timeSignature) return;
    const oldCount = this.meterStepCount();
    const newCount = timeSignature === '12/8' ? 12 : 16;
    this.drumTracks.update(tracks => tracks.map(track => {
      const steps = Array(newCount).fill(false);
      track.steps.forEach((active, index) => { if (active) steps[Math.round(index * newCount / oldCount) % newCount] = true; });
      return { ...track, steps };
    }));
    this.timeSignature.set(timeSignature);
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
    this.getAudioContext();
    this.isPlaying.set(true);
    this.currentStep.set(0);
    this.currentMeasureIndex.set(0);
    this.currentChordInMeasureIndex.set(0);
    this.tick();
    this.timerId = window.setInterval(() => this.tick(), this.getTickIntervalMs());
  }
  stopPlayback(): void {
    this.isPlaying.set(false);
    if (this.timerId !== null) { clearInterval(this.timerId); this.timerId = null; }
    this.highlightedNote.set(null);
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
    const measures = this.parsedMeasures();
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
    const midiNotes = parseChord(chords[chordIndex], this.simplifiedJazzVoicing());
    this.activeMidiNotes.set(midiNotes);

    const ticksPerDrumStep = totalTicks / this.meterStepCount();
    const drumStep = Math.floor(barStep / ticksPerDrumStep);
    if (barStep % ticksPerDrumStep === 0) {
      this.drumTracks().forEach(track => { if (track.steps[drumStep]) this.playDrumSound(track.id); });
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
        if (Math.floor(position * chords.length / synthPositions) === chordIndex) {
          chordStartPosition = position;
          break;
        }
      }
      const stepInsideChord = synthPosition - chordStartPosition;
      const noteToPlay = getArpeggioNote(midiNotes, style, stepInsideChord);
      this.highlightedNote.set(noteToPlay);
      this.playSound(noteToPlay, false, this.getTickIntervalMs() * synthStride * this.gateLength() / 100);
    }

    let nextStep = this.currentStep() + 1;
    let nextMeasureIndex = measureIndex;
    if (nextStep >= totalTicks) { nextStep = 0; nextMeasureIndex = (measureIndex + 1) % measures.length; }
    this.currentStep.set(nextStep);
    this.currentMeasureIndex.set(nextMeasureIndex);
  }

  private playDrumSound(type: DrumType): void {
    if (!this.drumsEnabled()) return;
    const ctx = this.getAudioContext();
    const now = ctx.currentTime;
    const track = this.drumTracks().find(item => item.id === type);
    const volume = ((track?.volume ?? 0) / 100) * (type === 'kick' ? 0.75 : 0.5);
    if (volume === 0) return;
    if (type === 'kick') {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.frequency.setValueAtTime(120, now); osc.frequency.exponentialRampToValueAtTime(0.01, now + 0.15);
      gain.gain.setValueAtTime(volume, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain); gain.connect(ctx.destination); osc.start(now); osc.stop(now + 0.16);
    } else {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
      const data = buffer.getChannelData(0); for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource(); noise.buffer = buffer;
      const filter = ctx.createBiquadFilter(); filter.type = type === 'snare' ? 'highpass' : 'bandpass'; filter.frequency.value = type === 'snare' ? 1000 : 7000;
      const gain = ctx.createGain(); gain.gain.setValueAtTime(volume * 0.6, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      noise.connect(filter); filter.connect(gain); gain.connect(ctx.destination); noise.start(now);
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
}
