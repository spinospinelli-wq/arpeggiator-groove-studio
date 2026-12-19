import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { appRoutes } from './app.routes';
import { getArpeggioNote, parseChord, parseMeasures, StudioStateService } from './studio-state.service';

describe('Phase 1 routes and shared playback state', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(appRoutes)] });
  });

  it('has all primary routes and a song fallback', () => {
    const paths = appRoutes.map(route => route.path);
    expect(paths).toContain('song');
    expect(paths).toContain('harmony');
    expect(paths).toContain('groove');
    expect(paths).toContain('library');
    expect(paths).toContain('settings');
    expect(paths).toContain('**');
  });

  it('navigates to the groove view and renders its page', async () => {
    const harness = await RouterTestingHarness.create('/groove');
    await harness.navigateByUrl('/groove');
    expect(harness.routeNativeElement?.textContent).toContain('Drum sequencer');
  });

  it('falls back from unknown routes to song', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/not-a-view');
    expect(router.url).toBe('/song');
  });

  it('parses pipe-separated measures and chords', () => {
    expect(parseMeasures('C | Am F | G7')).toEqual([
      { chords: ['C'] }, { chords: ['Am', 'F'] }, { chords: ['G7'] }
    ]);
  });

  it('calculates existing chord voicings and 7b9 root omission', () => {
    expect(parseChord('C').length).toBe(3);
    expect(parseChord('G7b9').length).toBe(5);
    expect(parseChord('G7♭9', true).length).toBe(4);
  });

  it('preserves drum and meter state in a shared service', () => {
    const studio = TestBed.inject(StudioStateService);
    const initialCount = studio.drumTracks().length;
    studio.toggleDrumStep('kick', 1);
    studio.setTimeSignature('12/8');
    expect(initialCount).toBe(4);
    expect(studio.meterStepCount()).toBe(12);
    expect(studio.drumTracks().every(track => track.steps.length === 12)).toBe(true);
  });

  it('provides live beat and drum cursor values', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.currentStep.set(4);
    expect(studio.currentBeat()).toBe(2);
    studio.setTimeSignature('12/8');
    studio.currentStep.set(6);
    expect(studio.currentBeat()).toBe(2);
  });

  it('clamps tempo and supports ±10 BPM adjustments', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setTempo(300);
    expect(studio.bpm()).toBe(240);
    studio.adjustTempo(-10);
    expect(studio.bpm()).toBe(230);
    studio.setTempo(20);
    expect(studio.bpm()).toBe(40);
  });

  it('defaults playback to continuous block chords', () => {
    const studio = TestBed.inject(StudioStateService);
    expect(studio.playbackStyle()).toBe('block');
  });

  it('cycles saliscendi arpeggios upward and downward', () => {
    const notes = [60, 64, 67];
    expect([0, 1, 2, 3, 4].map(step => getArpeggioNote(notes, 'updown', step)))
      .toEqual([60, 64, 67, 64, 60]);
  });

  it('marks the live chord in the Song view', async () => {
    const harness = await RouterTestingHarness.create('/song');
    const studio = TestBed.inject(StudioStateService);
    studio.setChordProgression('C | Am | F G');
    studio.currentMeasureIndex.set(2);
    studio.currentChordInMeasureIndex.set(1);
    studio.isPlaying.set(true);
    harness.detectChanges();
    await Promise.resolve();
    harness.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain('Canzone');
  });

  it('identifies the main beats in 4/4 and 12/8 grids', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setTimeSignature('4/4');
    expect([0, 4, 8, 12].every(step => studio.isMainBeatStep(step))).toBe(true);
    expect(studio.isMainBeatStep(3)).toBe(false);

    studio.setTimeSignature('12/8');
    expect([0, 3, 6, 9].every(step => studio.isMainBeatStep(step))).toBe(true);
    expect(studio.isMainBeatStep(2)).toBe(false);
  });
});
