import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { appRoutes } from './app.routes';
import { App } from './app';
import { chordUsesFlats, getArpeggioNote, midiNoteName, midiNoteNames, parseChord, parseChordSymbol, parseMeasures, transposeChord, StudioStateService } from './studio-state.service';
import { parseSongNotation, serializeSongNotation } from './song-notation';
import { createAgSongFile, fileNameForTitle, parseAgSongJson, serializeAgSong } from './song-file';
import { buildDrumFill, getBeatDurationSeconds, isFillBoundary, resolveActivePatternSlot, resolveFillLength, stepMapToFillEvents } from './drum-groove';
import { adaptDrumSteps, DRUM_GROOVE_PRESETS, presetsForMeter } from './drum-presets';
import { analyzeChordInKey, buildBassVoicing, parseKey, relativeKeyName } from './harmony-analysis';
import packageJson from '../../package.json';

describe('Phase 1 routes and shared playback state', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(appRoutes)] });
  });

  it('displays the three-component app version next to the title', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const heading = fixture.nativeElement.querySelector('h1');
    expect(heading?.textContent).toContain('Arpeggiator & Groove Studio');

    const version = fixture.nativeElement.querySelector('.brand-version');
    expect(version?.textContent?.trim()).toBe(`v${packageJson.version}`);
    expect(packageJson.version.split('.')).toHaveLength(3);
    expect(packageJson.version).toMatch(/^\d+\.\d+\.\d+$/);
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

  it('applies presets directly when clean and confirms in a dialog only after edits', async () => {
    const harness = await RouterTestingHarness.create('/groove');
    const studio = TestBed.inject(StudioStateService);
    const select = harness.routeNativeElement?.querySelector('#groove-preset') as HTMLSelectElement;

    // Clean state: selecting a 12/8 preset applies immediately with implied meter and no dialog.
    select.value = 'shuffle-128';
    select.dispatchEvent(new Event('change'));
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('[role="dialog"]')).toBeNull();
    expect(studio.timeSignature()).toBe('12/8');
    expect(studio.meterStepCount()).toBe(12);

    // Fill options are constrained to 12/8 (no slash pairs).
    const fill128Options = Array.from(harness.routeNativeElement?.querySelectorAll('.fill-controls select')[0]?.querySelectorAll('option') ?? [])
      .map(option => option.textContent?.trim());
    expect(fill128Options[1]).toBe('Triplet Gallop');
    expect(fill128Options.every(label => !label?.includes(' / '))).toBe(true);

    // Edit the current groove -> selecting another preset opens a confirmation dialog box.
    studio.toggleDrumStep('kick', 1);
    const before = [...studio.drumTracks().find(track => track.id === 'kick')!.steps];
    select.value = 'rock-44';
    select.dispatchEvent(new Event('change'));
    harness.detectChanges();

    const dialog = harness.routeNativeElement?.querySelector('[role="dialog"][aria-label="Confirm groove replacement"]');
    expect(dialog?.textContent).toContain('Replace your edited steps');
    expect(studio.drumTracks().find(track => track.id === 'kick')?.steps).toEqual(before);
    expect(studio.timeSignature()).toBe('12/8');
    (dialog?.querySelector('.secondary') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(studio.drumTracks().find(track => track.id === 'kick')?.steps).toEqual(before);
    expect(studio.timeSignature()).toBe('12/8');
  });

  it('keeps the selected tonic visible after navigating away from Harmony and back', async () => {
    const harness = await RouterTestingHarness.create('/harmony');
    const studio = TestBed.inject(StudioStateService);
    studio.setKeyTonic('F♯');

    await harness.navigateByUrl('/song');
    await harness.navigateByUrl('/harmony');
    harness.detectChanges();

    expect(studio.key()).toBe('F#');
    expect(studio.keyTonic()).toBe('F♯');
    expect(harness.routeNativeElement?.querySelector('select')?.value).toBe('F♯');
  });

  it('keeps selected fill patterns when navigating away from and back to Groove', async () => {
    const harness = await RouterTestingHarness.create('/groove');
    const studio = TestBed.inject(StudioStateService);
    studio.setFill4Pattern(3);
    studio.setFill8Pattern(5);

    await harness.navigateByUrl('/song');
    await harness.navigateByUrl('/groove');
    harness.detectChanges();

    expect(studio.fill4Pattern()).toBe(3);
    expect(studio.fill8Pattern()).toBe(5);
    const selects = harness.routeNativeElement?.querySelectorAll<HTMLSelectElement>('.fill-controls select');
    expect(selects?.[0].value).toBe('3');
    expect(selects?.[1].value).toBe('5');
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
    expect(initialCount).toBe(7);
    expect(studio.meterStepCount()).toBe(12);
    expect(studio.drumTracks().every(track => track.steps.length === 12)).toBe(true);
  });

  it('provides distinct built-in groove styles for both supported meters', () => {
    expect(presetsForMeter('4/4').map(preset => preset.style)).toEqual([
      'straight', 'hard-rock', 'shuffle', 'four-floor', 'funk', 'bossa', 'reggae', 'disco', 'pop'
    ]);
    expect(presetsForMeter('12/8').map(preset => preset.style)).toEqual([
      'straight', 'shuffle', 'hard-rock', 'four-floor', 'blues', 'swing', 'ballad'
    ]);
    expect(DRUM_GROOVE_PRESETS.every(preset => Object.values(preset.steps).flat().every(step => step >= 0 && step < (preset.meter === '12/8' ? 12 : 16)))).toBe(true);
  });

  it('adapts drum step grids to the destination meter length', () => {
    expect(adaptDrumSteps([true, false, false, true], 8)).toEqual([true, false, false, false, false, false, true, false]);
    expect(adaptDrumSteps([], 12)).toEqual(Array(12).fill(false));
  });

  it('applies a preset without changing mixer, mute, or effects settings', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.drumTracks.update(tracks => tracks.map(track => track.id === 'kick'
      ? { ...track, steps: Array(16).fill(true), volume: 31, muted: true, effects: { wet: 27, dry: 72, decaySeconds: 1.25, reverbPreset: 'hall' } }
      : track));
    studio.applyDrumPreset(DRUM_GROOVE_PRESETS.find(preset => preset.id === 'rock-44')!);

    const kick = studio.drumTracks().find(track => track.id === 'kick');
    expect(kick?.steps).toEqual([true, false, false, false, false, false, false, false, true, false, false, false, false, false, false, false]);
    expect(kick).toMatchObject({ volume: 31, muted: true, effects: { wet: 27, dry: 72, decaySeconds: 1.25, reverbPreset: 'hall' } });
  });

  it('provides live beat and drum cursor values', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.currentStep.set(4);
    expect(studio.currentBeat()).toBe(2);
    studio.setTimeSignature('12/8');
    studio.currentStep.set(6);
    expect(studio.currentBeat()).toBe(2);
    studio.currentBarCount.set(17);
    expect(studio.currentBarCount()).toBe(17);
    expect(studio.currentFourBarCount()).toBe(1);
    studio.currentBarCount.set(4);
    expect(studio.currentFourBarCount()).toBe(4);
    studio.currentBarCount.set(5);
    expect(studio.currentFourBarCount()).toBe(1);
  });

  it('offers both four-bar counter displays and changes with completed bars', async () => {
    const studio = TestBed.inject(StudioStateService);
    studio.currentBarCount.set(2);
    studio.isPlaying.set(true);
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.counter-pie')).toHaveLength(2);
    expect(fixture.nativeElement.querySelectorAll('.four-bar-pie .pie-slice.active')).toHaveLength(1);
    expect(fixture.nativeElement.querySelectorAll('.beat-pie .pie-slice.active')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.beat-pie .pie-slice')?.getAttribute('d'))
      .toBe('M20 20 L20 2 A18 18 0 0 1 38 20 Z');

    studio.counterDisplayMode.set('numbers');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.four-bar-indicator span.active')?.textContent).toBe('2');
  });

  it('exposes the counter display preference in Settings', async () => {
    const harness = await RouterTestingHarness.create('/settings');
    const studio = TestBed.inject(StudioStateService);
    const selects = harness.routeNativeElement?.querySelectorAll('select');
    const counterSelect = selects?.[selects.length - 1] as HTMLSelectElement;
    expect(counterSelect.value).toBe('pie');
    expect(Array.from(counterSelect.options).map(option => option.value)).toEqual(['numbers', 'pie']);

    studio.counterDisplayMode.set('numbers');
    harness.detectChanges();
    expect(counterSelect.value).toBe('numbers');
  });

  it('defaults the counter display to pie when loading an older song file', () => {
    const source = JSON.stringify({
      title: 'Legacy',
      progression: 'C | G7',
      mixer: { volume: 80, playbackStyle: 'block' }
    });
    const parsed = parseAgSongJson(source);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.mixer.counterDisplayMode).toBe('pie');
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

  it('parses sixth, diminished, semidiminished, and ninth qualities', () => {
    expect(parseChordSymbol('C6').qualityCode).toBe('6');
    expect(parseChordSymbol('Dm6').qualityCode).toBe('m6');
    expect(parseChordSymbol('B°').qualityCode).toBe('dim');
    expect(parseChordSymbol('Bdim7').qualityCode).toBe('dim7');
    expect(parseChordSymbol('Aø').qualityCode).toBe('m7b5');
    expect(parseChordSymbol('Asemidim').qualityCode).toBe('m7b5');
    expect(parseChordSymbol('C9').qualityCode).toBe('9');
    expect(parseChordSymbol('Cm9').qualityCode).toBe('m9');
    expect(parseChordSymbol('Cmaj9').qualityCode).toBe('maj9');
    expect(parseChordSymbol('Cadd9').qualityCode).toBe('add9');
  });

  it('keeps slash bass separate from chord quality', () => {
    expect(parseChordSymbol('C/E')).toEqual({
      root: 'C', quality: '', qualityCode: '', slashBass: 'E', intervals: [0, 4, 7]
    });
    expect(parseChordSymbol('Dm/A').slashBass).toBe('A');
    expect(parseChordSymbol('G7/B').qualityCode).toBe('7');
    expect(parseChord('C/E')[0]).toBeLessThan(60);
      expect(buildBassVoicing('F7b9/A', 'C', true)).toEqual([57, 69, 72, 75, 78]);
    });

    it('resolves enharmonic root spellings accepted by the chord parser', () => {
      expect(parseChord('E#')).toEqual([65, 69, 72]);
      expect(parseChord('Fb')).toEqual([64, 68, 71]);
  });

  it('recognizes Unicode diminished and flat-ninth spellings', () => {
    expect(parseChordSymbol('F°7').qualityCode).toBe('dim7');
    expect(parseChordSymbol('Aø7').qualityCode).toBe('m7b5');
    expect(parseChordSymbol('G7♭9').qualityCode).toBe('7b9');
  });

  it('transposes roots, qualities, and slash bass without changing meaning', () => {
    expect(transposeChord('C/E', 2)).toBe('D/F#');
    expect(transposeChord('Dm7/A', 3)).toBe('Fm7/C');
    expect(transposeChord('B°7', 1)).toBe('C°7');
  });

  it('builds interval voicings for ninth and half-diminished chords', () => {
    expect(parseChord('Cmaj9')).toHaveLength(5);
    expect(parseChord('Cm9')).toHaveLength(5);
    expect(parseChord('Aø7')).toHaveLength(4);
  });

  it('simplifies only flat-ninth chords when simplified jazz voicing is enabled', () => {
    expect(parseChord('F7', true)).toEqual([65, 69, 72, 75]);
    expect(parseChord('F7b9', true)).toEqual([69, 72, 75, 78]);

    const studio = TestBed.inject(StudioStateService);
    studio.simplifiedJazzVoicing.set(true);
    studio.omitChordRoot.set(false);
    studio.setChordProgression('F7');
    expect(studio.currentChordVoicingNames()).toEqual(['F', 'A', 'C', 'E♭']);
    expect(studio.currentChordOmittedRootName()).toBeNull();
    studio.setChordProgression('F7b9');
    expect(studio.currentChordVoicingNames()).toEqual(['A', 'C', 'E♭', 'G♭']);
    expect(studio.currentChordOmittedRootName()).toBe('F');
  });

  it('renders the simplified F7b9 root in the muted synopsis style', async () => {
    const harness = await RouterTestingHarness.create('/song');
    const studio = TestBed.inject(StudioStateService);
    studio.setChordProgression('F7b9');
    studio.simplifiedJazzVoicing.set(true);
    studio.omitChordRoot.set(false);
    harness.detectChanges();

    const mutedRoot = harness.routeNativeElement?.querySelector('.voicing-synopsis .omitted-root');
    expect(mutedRoot?.textContent?.trim()).toBe('F');
    expect(harness.routeNativeElement?.querySelector('.voicing-synopsis strong')?.textContent?.replace(/\s+/g, ' ').trim())
      .toContain('F · A · C · E♭ · G♭');
  });

  it('disables simplified jazz voicing when omit-root is selected', async () => {
    const harness = await RouterTestingHarness.create('/harmony');
    const checks = harness.routeNativeElement?.querySelectorAll<HTMLInputElement>('.check-row input[type="checkbox"]');
    expect(checks).toHaveLength(2);
    expect(checks?.[0].disabled).toBe(false);

    TestBed.inject(StudioStateService).omitChordRoot.set(true);
    harness.detectChanges();
    expect(checks?.[0].disabled).toBe(true);
    expect(checks?.[0].parentElement?.classList.contains('disabled-option')).toBe(true);
  });

  it('converts MIDI note numbers to note names', () => {
    expect(midiNoteName(60)).toBe('C');
    expect(midiNoteName(61)).toBe('C#');
    expect(midiNoteName(63)).toBe('D#');
    expect(midiNoteName(67)).toBe('G');
  });

  it('converts note names to MIDI note numbers', () => {
    expect(midiNoteNames('C')).toContain(60);
    expect(midiNoteNames('C#')).toContain(61);
    expect(midiNoteNames('D#')).toContain(63);
    expect(midiNoteNames('G')).toContain(67);
  });

  it('converts MIDI voicings to readable note names', () => {
    expect(midiNoteName(60)).toBe('C');
    expect(midiNoteName(64)).toBe('E');
    expect(midiNoteName(67)).toBe('G');
    expect(midiNoteNames([60, 64, 67])).toEqual(['C', 'E', 'G']);
  });

  it('provides a current-chord note-name preview in the shared service', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setChordProgression('C/E | Am | F G');
    studio.currentMeasureIndex.set(0);
    studio.currentChordInMeasureIndex.set(0);
    expect(studio.currentChordVoicingNames()).toEqual(['E', 'C', 'G']);
  });

  it('uses flat or sharp spellings based on the chord name', () => {
    expect(chordUsesFlats('Bb')).toBe(true);
    expect(chordUsesFlats('Eb7')).toBe(true);
    expect(chordUsesFlats('C/E')).toBe(false);
    expect(chordUsesFlats('F#')).toBe(false);
    expect(midiNoteNames([61, 65, 68], false, true)).toEqual(['C♯', 'F', 'G♯']);
    expect(midiNoteNames([61, 65, 68], true, true)).toEqual(['D♭', 'F', 'A♭']);
  });

  it('shows Bemolle chord voicings with Unicode flat alterations', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setChordProgression('Bb | Eb7');
    studio.currentMeasureIndex.set(0);
    studio.currentChordInMeasureIndex.set(0);
    expect(studio.currentChordVoicingNames()).toEqual(['B♭', 'D', 'F']);
  });

  it('voices Cdim as a four-note diminished seventh chord', () => {
    expect(parseChord('Cdim')).toHaveLength(4);
    expect(parseChord('Cdim')).toEqual([60, 63, 66, 69]);
  });

  it('includes the Un giorno credi preset sequence', () => {
    const studio = TestBed.inject(StudioStateService);
    const preset = studio.presets.find(item => item.label === 'Un giorno credi');
    expect(preset?.code).toBe('C | G | Edim | Dmin | G7 | Am Am7 | D7 | G G9');
  });

  it('includes the requested Blues in F progression', () => {
    const studio = TestBed.inject(StudioStateService);
    const preset = studio.presets.find(item => item.label === 'Blues in F');
    const expected = 'F7 | F7 | F7 | F7 | Bb7 | Bb7 | F7 | F7 | C7 | Bb7 | F7 | C7 |';
    expect(preset?.code).toBe(expected);
    expect(studio.chordProgressionStr()).toBe(expected);
  });

  it('parses section labels and legacy pipe-separated notation', () => {
    const parsed = parseSongNotation('| A: C/G G | D-\n| Outro: F F- | Bb7 |');
    expect(parsed.measures.map(measure => measure.chords)).toEqual([
      ['C/G', 'G'], ['D-'], ['F', 'F-'], ['Bb7']
    ]);
    expect(parsed.measures[0].sectionLabel).toBe('A');
    expect(parsed.measures[1].sectionLabel).toBeUndefined();
    expect(parsed.measures[2].sectionLabel).toBe('Outro');
    expect(parsed.measures[3].sectionLabel).toBeUndefined();
  });

  it('expands the confirmed multiple-ending example exactly', () => {
    const parsed = parseSongNotation('|: C | C | A- | 1. G G- | G7 | 2. F D- | G :|');
    expect(parsed.expandedMeasures.flatMap(measure => measure.chords)).toEqual([
      'C', 'C', 'A-', 'G', 'G-', 'G7',
      'C', 'C', 'A-', 'F', 'D-', 'G'
    ]);
  });

  it('repeats a repeat block twice when no endings are present', () => {
    const parsed = parseSongNotation('|: C | G :|');
    expect(parsed.expandedMeasures.map(measure => measure.chords.join(' '))).toEqual(['C', 'G', 'C', 'G']);
  });

  it('expands inline repeat markers and alternate endings before following measures', () => {
    const parsed = parseSongNotation('|: A | 1. D | 2. E7 :| C-# | B- |');

    expect(parsed.expandedMeasures.flatMap(measure => measure.chords)).toEqual([
      'A', 'D', 'A', 'E7', 'C-#', 'B-'
    ]);
  });

  it('serializes and parses structured measure metadata', () => {
    const source = parseSongNotation('| A: C | Am | |: F | 1. G G- | G7 | 2. F D- | G :|');
    const serialized = serializeSongNotation(source.measures);
    const roundTrip = parseSongNotation(serialized);
    expect(roundTrip.measures).toEqual(source.measures);
  });

  it('keeps the Song view limited to text notation and notation-preserving measures', async () => {
    const harness = await RouterTestingHarness.create('/song');
    const studio = TestBed.inject(StudioStateService);
    studio.setChordProgression('| A: |: C | 1. G G- | G7 | 2. F D- | G :|');
    harness.detectChanges();

    const text = harness.routeNativeElement?.textContent ?? '';
    expect(text).toContain('Notazione della canzone');
    expect(text).not.toContain('Editor strutturato');
    expect(text).not.toContain('Playback espanso');
  });

  it('copies notation only after activating the explicit copy button', async () => {
    const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    });

    try {
      const harness = await RouterTestingHarness.create('/song');
      const studio = TestBed.inject(StudioStateService);
      const notation = 'A: | C | G7 |';
      studio.setChordProgression(notation);
      harness.detectChanges();

      const headingRow = harness.routeNativeElement?.querySelector('.notation-heading-row');
      expect(headingRow?.querySelector('label')?.textContent).toContain('Notazione della canzone');
      expect(headingRow?.querySelector('.notation-copy')).not.toBeNull();
      expect(headingRow?.querySelector('#chord-input')).toBeNull();

      const textarea = harness.routeNativeElement?.querySelector('#chord-input') as HTMLTextAreaElement;
      textarea.focus();
      textarea.setSelectionRange(0, notation.length);
      textarea.dispatchEvent(new Event('select', { bubbles: true }));
      expect(writeText).not.toHaveBeenCalled();

      const copyButton = harness.routeNativeElement?.querySelector('[aria-label="Copia notazione"]') as HTMLButtonElement;
      copyButton.click();
      await Promise.resolve();
      harness.detectChanges();

      expect(writeText).toHaveBeenCalledOnce();
      expect(writeText).toHaveBeenCalledWith(notation);
      expect(harness.routeNativeElement?.textContent).toContain('Notazione copiata.');
    } finally {
      if (clipboardDescriptor) {
        Object.defineProperty(navigator, 'clipboard', clipboardDescriptor);
      } else {
        Reflect.deleteProperty(navigator, 'clipboard');
      }
    }
  });

  it('does not treat a colon-ended letter-number label as a chord', () => {
    const parsed = parseSongNotation('|: A: F | Bb | F | 1. Eb7 | 2. Ab- :|');

    expect(parsed.measures.map(measure => measure.chords)).toEqual([
      ['F'], ['Bb'], ['F'], ['Eb7'], ['Ab-']
    ]);
  });

  it('distinguishes A and A7 chords from A: and A7: section labels', () => {
    const chords = parseSongNotation('| A | A7');
    expect(chords.measures.map(measure => measure.chords)).toEqual([['A'], ['A7']]);
    expect(chords.measures.every(measure => !measure.sectionLabel)).toBe(true);

    const labels = parseSongNotation('| A: C | A7: D-');
    expect(labels.measures.map(measure => measure.chords)).toEqual([['C'], ['D-']]);
    expect(labels.measures[0].sectionLabel).toBe('A');
    expect(labels.measures[1].sectionLabel).toBe('A7');
  });

  it('uses A: as a standalone section label in text notation', () => {
    const parsed = parseSongNotation('A:\n| C | G | Am | F |');
    expect(parsed.measures.map(measure => measure.chords)).toEqual([
      ['C'], ['G'], ['Am'], ['F']
    ]);
    expect(parsed.measures[0].sectionLabel).toBe('A');
    expect(parsed.measures.slice(1).every(measure => !measure.sectionLabel)).toBe(true);
  });

  it('ignores comments in human-readable notation', () => {
    const parsed = parseSongNotation('# Comment\nA:\n| C | G |');
    expect(parsed.measures.map(measure => measure.chords)).toEqual([['C'], ['G']]);
  });

  it('serializes and parses a complete versioned song file', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setTitle('Autumn Leaves');
    studio.setKey('G');
    studio.setTempo(120);
    studio.setTimeSignature('4/4');
    studio.setChordProgression('A:\n| Cm7 F7 | Bbmaj7 Ebmaj7 |');

    const source = serializeAgSong({
      title: studio.title(),
      key: studio.key(),
      meter: studio.timeSignature(),
      tempo: studio.bpm(),
      notationText: studio.chordProgressionStr(),
      drumsEnabled: studio.drumsEnabled(),
      drumTracks: studio.drumTracks(),
      volume: studio.volume(),
      playbackStyle: studio.playbackStyle()
    });
    const result = parseAgSongJson(source);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.format).toBe('ArpeggiatorGrooveStudio');
      expect(result.value.version).toBe(1);
      expect(result.value.title).toBe('Autumn Leaves');
      expect(result.value.notation.text).toContain('A:');
      expect(result.value.drums.tracks).toHaveLength(7);
    }
  });

  it('round-trips bounded per-instrument reverb and decay settings', () => {
    const source = JSON.stringify({
      title: 'Effects',
      progression: 'C | G',
      drums: { tracks: [{ id: 'kick', name: 'Kick', steps: [], volume: 40, effects: { wet: 130, dry: -5, decaySeconds: 4, reverbPreset: 'hall' } }] }
    });
    const result = parseAgSongJson(source);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.drums.tracks[0].effects).toEqual({ wet: 100, dry: 0, decaySeconds: 3, reverbPreset: 'hall' });
    }
  });

  it('writes drum effect controls into an exported song and restores them', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setDrumEffects('kick', { wet: 35, dry: 80, decaySeconds: 1.1, reverbPreset: 'plate' });
    const exported = JSON.stringify(studio.createRecoverySnapshot());
    const result = parseAgSongJson(exported);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.drums.tracks.find(track => track.id === 'kick')?.effects)
        .toEqual({ wet: 35, dry: 80, decaySeconds: 1.1, reverbPreset: 'plate' });
    }
  });

  it('keeps legacy drum tracks on their original sound defaults', () => {
    const result = parseAgSongJson(JSON.stringify({ title: 'Legacy drums', progression: 'C', drums: { tracks: [{ id: 'kick', name: 'Kick', steps: [true] }] } }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.drums.tracks[0].effects).toBeUndefined();
  });

  it('migrates legacy progression data with a warning', () => {
    const result = parseAgSongJson(JSON.stringify({
      title: 'Legacy',
      meter: '4/4',
      tempo: 100,
      progression: 'C | G | Am | F'
    }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.progression).toBe('C | G | Am | F');
      expect(result.warnings.length).toBeGreaterThan(0);
    }
  });

  it('rejects invalid JSON and missing notation', () => {
    expect(parseAgSongJson('{bad json').ok).toBe(false);
    expect(parseAgSongJson(JSON.stringify({ title: 'Missing notation' })).ok).toBe(false);
  });

  it('creates diff-friendly song filenames', () => {
    expect(fileNameForTitle('Autumn Leaves')).toBe('autumn-leaves.groove.json');
    expect(fileNameForTitle('Canzone in Ré')).toBe('canzone-in-re.groove.json');
  });

  it('highlights only the active bar and active chord, never first chords in every bar', async () => {
    const harness = await RouterTestingHarness.create('/song');
    const studio = TestBed.inject(StudioStateService);
    studio.setChordProgression('A: | C Am | F G | C G | F G7 |');
    studio.isPlaying.set(true);
    studio.currentMeasureIndex.set(1);
    studio.currentChordInMeasureIndex.set(1);
    harness.detectChanges();

    const elements = harness.routeNativeElement?.querySelectorAll('.notation-measure') ?? [];
    expect(elements.length).toBe(4);

    const activeMeasure = harness.routeNativeElement?.querySelectorAll('.notation-measure.active') ?? [];
    expect(activeMeasure.length).toBe(1);

    const currentChords = harness.routeNativeElement?.querySelectorAll('.chord.current') ?? [];
    expect(currentChords.length).toBe(1);
    expect(currentChords[0]?.querySelector('.chord-symbol')?.textContent).toBe('G');
  });

  it('uses notation.sections as authoritative over conflicting notation.text', () => {
    const result = parseAgSongJson(JSON.stringify({
      format: 'ArpeggiatorGrooveStudio',
      version: 1,
      title: 'Conflict test',
      key: 'C',
      meter: '4/4',
      tempo: 120,
      notation: {
        text: 'A:\n| C | G |',
        sections: [
          { chords: ['D'], sectionLabel: 'B' },
          { chords: ['Am', 'F'] }
        ]
      }
    }));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.notation.sections.map(measure => measure.chords)).toEqual([
        ['D'], ['Am', 'F']
      ]);
      expect(result.value.notation.sections[0].sectionLabel).toBe('B');
      expect(result.value.notation.text).toContain('B:');
      expect(result.value.notation.text).not.toContain('C | G');
      expect(result.warnings).toContain('notation.text differisce da notation.sections: sono state utilizzate le sezioni strutturate.');
    }
  });

  describe('Phase 5 regression coverage', () => {
    it('includes crash, cowbell and brush tracks with mute migration defaults', () => {
      const studio = TestBed.inject(StudioStateService);
      expect(studio.drumTracks().map(track => track.id)).toEqual([
        'kick', 'snare', 'snareBrush', 'hihatClosed', 'hihatOpen', 'crash', 'cowbell'
      ]);
      expect(studio.drumTracks().every(track => track.muted === false)).toBe(true);
      studio.setDrumMute({ id: 'crash', muted: true });
      expect(studio.drumTracks().find(track => track.id === 'crash')?.muted).toBe(true);
    });

    it('detects deterministic 4, 8 and 16 bar fill boundaries', () => {
      expect([3, 7, 11, 15].every(index => isFillBoundary(index, 4))).toBe(true);
      expect(isFillBoundary(3, 8)).toBe(false);
      expect(isFillBoundary(7, 8)).toBe(true);
      expect(isFillBoundary(15, 16)).toBe(true);
    });

    it('produces fill events at later boundaries for songs shorter than the fill interval', () => {
      const studio = TestBed.inject(StudioStateService);
      studio.setFill4Pattern(0);
      studio.setFill8Pattern(2);
      expect(studio.getFillEvents(3)).toEqual([]);
      expect(studio.getFillEvents(7)).toEqual(buildDrumFill('4/4', 2));
    });

    it('builds shared fill events for 4/4 and 12/8', () => {
      expect(buildDrumFill('4/4', 1).every(event => event.step >= 0 && event.step < 16)).toBe(true);
      expect(buildDrumFill('12/8', 3).every(event => event.step >= 0 && event.step < 12)).toBe(true);
      expect(buildDrumFill('12/8', 3).some(event => event.step === 11)).toBe(true);
    });

    it('keeps the groove active before the turnaround in every 4/4 and 12/8 fill template', () => {
      for (const pattern of [1, 2, 3, 4, 5, 6, 7] as const) {
        const events44 = buildDrumFill('4/4', pattern);
        expect(events44.some(event => event.step < 8)).toBe(true);
        expect(events44.some(event => event.step === 15 && event.instrument === 'crash')).toBe(true);

        const events128 = buildDrumFill('12/8', pattern);
        expect(events128.some(event => event.step < 6)).toBe(true);
        expect(events128.some(event => event.step === 11 && event.instrument === 'crash')).toBe(true);
      }
    });

    it('tracks crash timing in 4/4 and 12/8', () => {
      expect(getBeatDurationSeconds(60)).toBe(1);
      expect(getBeatDurationSeconds(72)).toBeCloseTo(0.833, 2);
    });

    it('calculates one-beat crash decay duration from BPM', () => {
      expect(getBeatDurationSeconds(120)).toBe(0.5);
      expect(getBeatDurationSeconds(60)).toBe(1);
      expect(getBeatDurationSeconds(0)).toBe(0);
    });
  });

  describe('Phase 6 regression coverage', () => {
    it('parses major and minor keys', () => {
      expect(parseKey('C')).toEqual({ tonic: 'C', tonicSemitone: 0, mode: 'major' });
      expect(parseKey('Am')).toEqual({ tonic: 'A', tonicSemitone: 9, mode: 'minor' });
      expect(parseKey('Bb')).toEqual({ tonic: 'BB', tonicSemitone: 10, mode: 'major' });
    });

    it('derives relative major and minor key names', () => {
      expect(relativeKeyName('C')).toBe('Am');
      expect(relativeKeyName('Am')).toBe('C');
      expect(relativeKeyName('G')).toBe('Em');
    });

    it('calculates Roman grades and secondary dominants', () => {
      expect(analyzeChordInKey('C', 'C').romanNumeral).toBe('I');
      expect(analyzeChordInKey('Am', 'C').romanNumeral).toBe('vi');
      expect(analyzeChordInKey('G7', 'C').romanNumeral).toBe('V7');
      expect(analyzeChordInKey('Bb', 'C').romanNumeral).toBe('bVII');
      expect(analyzeChordInKey('F#', 'C').romanNumeral).toBe('#IV');
      expect(analyzeChordInKey('Eb7', 'C').romanNumeral).toBe('bIII7');
      expect(analyzeChordInKey('C/G', 'C').romanNumeral).toBe('I/5');
      expect(analyzeChordInKey('C/E', 'C').romanNumeral).toBe('I/3');
      expect(analyzeChordInKey('D7', 'C').secondaryDominant).toBe('V/V');
      expect(analyzeChordInKey('A7', 'C').secondaryDominant).toBe('V/ii');
    });

    it('uses enharmonic and slash-bass notation clearly', () => {
      expect(analyzeChordInKey('Db', 'C').accidentals).toContain('♭');
      expect(analyzeChordInKey('C/E', 'C').slashBassNotation).toBe('E');
      expect(analyzeChordInKey('Bb/D', 'C').slashBassNotation).toBe('D');
    });

    it('omits the chord root while preserving slash bass and upper tones', () => {
      const normal = buildBassVoicing('C/E', 'C', false);
      const omitted = buildBassVoicing('C/E', 'C', true);
      expect(normal).toEqual([60, 64, 67]);
      expect(omitted[0]).toBe(52);
      expect(omitted).not.toContain(60);
    });

    it('removes the root from emitted notes when root omission is enabled', () => {
      const omitted = buildBassVoicing('G7', 'C', true);
      expect(omitted).toEqual([71, 74, 77]);
      expect(buildBassVoicing('F7', 'C', false)).toEqual([65, 69, 72, 75]);
      expect(buildBassVoicing('F7', 'C', true)).toEqual([69, 72, 75]);
    });

    it('keeps the flat ninth when omitting the root from F7b9', () => {
      expect(buildBassVoicing('F7b9', 'C', false)).toEqual([65, 69, 72, 75, 78]);
      expect(buildBassVoicing('F7b9', 'C', true)).toEqual([69, 72, 75, 78]);
    });

    it('keeps all recognized chord tones and removes only the root when requested', () => {
      const qualities: Array<[string, number[]]> = [
        ['maj9', [0, 4, 7, 11, 14]], ['7b9', [0, 4, 7, 10, 13]], ['7♭9', [0, 4, 7, 10, 13]],
        ['dom7b9', [0, 4, 7, 10, 13]], ['dom7♭9', [0, 4, 7, 10, 13]],
        ['m7b5', [0, 3, 6, 10]], ['ø7', [0, 3, 6, 10]], ['half-diminished7', [0, 3, 6, 10]],
        ['half diminished7', [0, 3, 6, 10]], ['min7', [0, 3, 7, 10]], ['m7', [0, 3, 7, 10]],
        ['maj7', [0, 4, 7, 11]], ['min6', [0, 3, 7, 9]], ['m6', [0, 3, 7, 9]],
        ['dim7', [0, 3, 6, 9]], ['°7', [0, 3, 6, 9]], ['sus4', [0, 5, 7]], ['sus2', [0, 2, 7]],
        ['add9', [0, 4, 7, 14]], ['m9', [0, 3, 7, 10, 14]], ['dom7', [0, 4, 7, 10]],
        ['7', [0, 4, 7, 10]], ['dim', [0, 3, 6, 9]], ['°', [0, 3, 6]], ['semidim', [0, 3, 6, 10]],
        ['ø', [0, 3, 6, 10]], ['min', [0, 3, 7]], ['m', [0, 3, 7]], ['-', [0, 3, 7]],
        ['maj', [0, 4, 7]], ['', [0, 4, 7]], ['6', [0, 4, 7, 9]], ['9', [0, 4, 7, 10, 14]],
        ['5', [0, 7]]
      ];

      for (const [quality, intervals] of qualities) {
        const chord = `C${quality}`;
        const expected = intervals.map(interval => 60 + interval);
        expect(parseChord(chord), `${chord} parser`).toEqual(expected);
        expect(buildBassVoicing(chord, 'C', false), `${chord} full voicing`).toEqual(expected);
        expect(buildBassVoicing(chord, 'C', true), `${chord} omit-root voicing`).toEqual(expected.filter(note => note !== 60));
      }
    });

    it('keeps root omission opt-in in shared state', () => {
      const studio = TestBed.inject(StudioStateService);
      studio.omitChordRoot.set(false);
      studio.setChordProgression('C/E | Am');
      studio.setKey('C');
      expect(studio.currentChordVoicingNames()).toContain('C');
      studio.omitChordRoot.set(true);
      expect(studio.omitChordRoot()).toBe(true);
    });

    it('shows an omitted root separately from the sounding upper tones', () => {
      const studio = TestBed.inject(StudioStateService);
      studio.setChordProgression('F7');
      studio.omitChordRoot.set(true);
      expect(studio.currentChordOmittedRootName()).toBe('F');
      expect(studio.currentChordVoicingNames()).toEqual(['A', 'C', 'E♭']);

      studio.omitChordRoot.set(false);
      expect(studio.currentChordOmittedRootName()).toBeNull();
      expect(studio.currentChordVoicingNames()).toEqual(['F', 'A', 'C', 'E♭']);
    });

    it('shows F7b9 root muted and preserves all upper chord tones', () => {
      const studio = TestBed.inject(StudioStateService);
      studio.setChordProgression('F7b9');
      studio.omitChordRoot.set(true);

      expect(studio.currentChordOmittedRootName()).toBe('F');
      expect(studio.currentChordVoicingNames()).toEqual(['A', 'C', 'E♭', 'G♭']);
    });
  });

  it('shows one external bar label and harmonic chord grades in the Canzone view', async () => {
    const harness = await RouterTestingHarness.create('/song');
    const studio = TestBed.inject(StudioStateService);
    studio.setKey('C');
    studio.setChordProgression('C | Am | G7');
    harness.detectChanges();

    const text = harness.routeNativeElement?.textContent ?? '';
    expect(text).not.toContain('Battuta 1');
    expect(harness.routeNativeElement?.querySelectorAll('.measure-badge')).toHaveLength(0);
    expect(harness.routeNativeElement?.querySelectorAll('.notation-line-label')).toHaveLength(1);
  });

  it('shows phase 6 harmonic interpretations in each notation cell', async () => {
    const harness = await RouterTestingHarness.create('/song');
    const studio = TestBed.inject(StudioStateService);
    studio.setKey('C');
    studio.setChordProgression('C | Am | G7 | D7 | F G7');
    harness.detectChanges();

    const labels = Array.from(harness.routeNativeElement?.querySelectorAll('.measure-harmony') ?? [])
      .map(label => label.textContent?.trim());
    expect(labels).toEqual(['I', 'vi', 'V7', 'II7', 'IV · V7']);
  });

  it('renders section labels in the upper-left corner of each section first cell like endings', async () => {
    const harness = await RouterTestingHarness.create('/song');
    const studio = TestBed.inject(StudioStateService);
    studio.setChordProgression('A:\n| C | Am | B:\n| F | G7 | C:\n| Em | Outro:\n| 1. D- | 2. G7 |');
    harness.detectChanges();

    const measures = Array.from(harness.routeNativeElement?.querySelectorAll('.notation-measure') ?? []);
    expect(measures).toHaveLength(7);

    const sectionMarkers = measures.map(
      measure => measure.querySelector('.measure-top-left .section-marker')?.textContent?.trim() ?? null
    );
    expect(sectionMarkers).toEqual(['A', null, 'B', null, 'C', 'Outro', null]);

    const endingMarkers = measures.map(
      measure => measure.querySelector('.measure-top-left .ending-marker')?.textContent?.trim() ?? null
    );
    expect(endingMarkers).toEqual([null, null, null, null, null, '1.', '2.']);

    expect(measures[0]?.querySelector('.measure-notation .notation-marker')).toBeNull();
  });

  it('shows chord tones and parenthesizes tones omitted from the Harmony voicing', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setChordProgression('C7b9');
    studio.simplifiedJazzVoicing.set(true);
    expect(studio.harmonyAnalysis()[0].notes).toContain('(C)');
    expect(studio.harmonyAnalysis()[0].notes).toContain('E');
    expect(studio.harmonyAnalysis()[0].notes).not.toContain('C');
  });

  it('spells Harmony chord tones according to the tonic accidental', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setKey('Bb');
    studio.setChordProgression('F#');
    expect(studio.harmonyAnalysis()[0].notes).toEqual(['G♭', 'B♭', 'D♭']);

    studio.setKey('F#');
    studio.setChordProgression('Bb');
    expect(studio.harmonyAnalysis()[0].notes).toEqual(['A♯', 'D', 'F']);
  });

  it('uses the flat notes in F tonality for F7 and C7', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setKey('F');
    studio.setChordProgression('F7 | C7');

    expect(studio.harmonyAnalysis().map(chord => chord.notes)).toEqual([
      ['F', 'A', 'C', 'E♭'],
      ['C', 'E', 'G', 'B♭']
    ]);
  });

  it('does not treat an inline repeat end as part of the preceding chord', () => {
    const parsed = parseSongNotation('|: A7 :| C#-7 |');

    expect(parsed.measures.map(measure => measure.chords)).toEqual([
      ['A7'], ['C#-7']
    ]);
    expect(parsed.measures[0].repeatStart).toBe(true);
    expect(parsed.measures[0].repeatEnd).toBe(true);
    expect(parsed.expandedMeasures.flatMap(measure => measure.chords)).toEqual([
      'A7', 'A7', 'C#-7'
    ]);
  });

  it('groups notation measures in rows of eight wide and four narrow', async () => {
    const harness = await RouterTestingHarness.create('/song');
    const studio = TestBed.inject(StudioStateService);
    studio.setChordProgression('| C | D | E | F | G | A | B | C7 | Dm | Em |');

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1000 });
    window.dispatchEvent(new Event('resize'));
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelectorAll('.notation-row').length).toBe(2);

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 800 });
    window.dispatchEvent(new Event('resize'));
    await Promise.resolve();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelectorAll('.notation-row').length).toBe(3);
  });
});

  it('round-trips the four-bar counter display preference with a song', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.counterDisplayMode.set('pie');
    const saved = studio.createRecoverySnapshot();
    expect(saved.mixer.counterDisplayMode).toBe('pie');

    const parsed = parseAgSongJson(serializeAgSong({
      title: saved.title,
      key: saved.key,
      meter: saved.meter,
      tempo: saved.tempo,
      notationText: saved.notation.text,
      drumsEnabled: saved.drums.enabled,
      drumTracks: saved.drums.tracks,
      volume: saved.mixer.volume,
      playbackStyle: saved.mixer.playbackStyle,
      omitRoot: saved.mixer.omitRoot,
      counterDisplayMode: saved.mixer.counterDisplayMode
    }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      studio.counterDisplayMode.set('numbers');
      studio.applySongFile(parsed.value);
      expect(studio.counterDisplayMode()).toBe('pie');
    }
  });

describe('Phase 10 editable drum patterns', () => {
  beforeEach(() => {
    try { localStorage.clear(); } catch {}
    TestBed.configureTestingModule({ providers: [provideRouter(appRoutes)] });
  });

  it('starts with four distinct editable one-bar pattern grids in 4/4 and adapts all slots to 12/8', () => {
    const studio = TestBed.inject(StudioStateService);
    const standardSnap = JSON.stringify(studio.drumTracks().map(t => t.steps));
    const fill4Snap = JSON.stringify(studio.drumFillSlots().fill4.steps);
    const fill8Snap = JSON.stringify(studio.drumFillSlots().fill8.steps);
    const fill16Snap = JSON.stringify(studio.drumFillSlots().fill16.steps);

    expect(new Set([standardSnap, fill4Snap, fill8Snap, fill16Snap]).size).toBe(4);
    expect(studio.drumTracks().every(t => t.steps.length === 16)).toBe(true);
    expect(Object.values(studio.drumFillSlots()).every(slot => Object.values(slot.steps).every(steps => steps.length === 16))).toBe(true);

    studio.setTimeSignature('12/8');
    expect(studio.drumTracks().every(t => t.steps.length === 12)).toBe(true);
    expect(Object.values(studio.drumFillSlots()).every(slot => Object.values(slot.steps).every(steps => steps.length === 12))).toBe(true);
  });

  it('isolates edits per slot and preserves mixer volume, mute, and effects across slot switches', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setDrumVolume({ id: 'snare', volume: 63 });
    studio.setDrumMute({ id: 'hihatOpen', muted: true });
    studio.setDrumEffects('snare', { wet: 35, dry: 65, decaySeconds: 1.1, reverbPreset: 'plate' });

    const standardKickBefore = [...studio.drumTracks().find(t => t.id === 'kick')!.steps];
    studio.setActiveDrumPatternSlot('fill4');
    const fill4KickBefore = studio.drumFillSlots().fill4.steps.kick[0];
    studio.toggleDrumStep('kick', 0);

    expect(studio.drumFillSlots().fill4.steps.kick[0]).toBe(!fill4KickBefore);
    expect(studio.drumTracks().find(t => t.id === 'kick')?.steps).toEqual(standardKickBefore);
    expect(studio.activeDrumGridTracks().find(t => t.id === 'snare')).toMatchObject({
      volume: 63,
      effects: { wet: 35, dry: 65, decaySeconds: 1.1, reverbPreset: 'plate' }
    });
    expect(studio.activeDrumGridTracks().find(t => t.id === 'hihatOpen')?.muted).toBe(true);

    studio.clearDrums();
    expect(studio.drumFillSlots().fill4.enabled).toBe(true);
    expect(Object.values(studio.drumFillSlots().fill4.steps).every(steps => steps.every(step => !step))).toBe(true);
    expect(studio.drumTracks().find(t => t.id === 'kick')?.steps).toEqual(standardKickBefore);
  });

  it('replaces the standard groove on 4/8/16-bar boundaries with 16->8->4 precedence', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setFillSlotEnabled('fill4', true);
    studio.setFillSlotEnabled('fill8', true);
    studio.setFillSlotEnabled('fill16', true);

    expect(resolveActivePatternSlot(0, studio.drumFillSlots())).toBe('standard');
    expect(resolveActivePatternSlot(3, studio.drumFillSlots())).toBe('fill4');
    expect(resolveActivePatternSlot(7, studio.drumFillSlots())).toBe('fill8');
    expect(resolveActivePatternSlot(15, studio.drumFillSlots())).toBe('fill16');

    // Verify scheduler plays only the fill slot's steps on bar 4 (no standard hi-hat bleed).
    const played: string[] = [];
    vi.spyOn(studio as unknown as { playDrumSound: (id: string) => void }, 'playDrumSound')
      .mockImplementation((id: string) => { played.push(id); });
    vi.spyOn(studio as unknown as { playSound: () => void }, 'playSound')
      .mockImplementation(() => {});

    studio.setActiveDrumPatternSlot('fill4');
    studio.clearDrums();
    studio.toggleDrumStep('crash', 15);
    studio.currentBarCount.set(4);
    studio.currentStep.set(0);
    studio.isPlaying.set(true);

    // Step through all 16 ticks of bar 4; only crash on step 15 should trigger.
    for (let tick = 0; tick < 16; tick++) {
      (studio as unknown as { tick: () => void }).tick();
    }
    expect(played).toEqual(['crash']);

    // Clearing a fill bar while enabled plays silence instead of falling back to standard.
    played.length = 0;
    studio.clearDrums();
    studio.currentBarCount.set(4);
    studio.currentStep.set(0);
    for (let tick = 0; tick < 16; tick++) {
      (studio as unknown as { tick: () => void }).tick();
    }
    expect(played).toEqual([]);
    expect(studio.getFillEvents(3)).toEqual([]);
  });

  it('confirms fill template changes in a dialog only when the target fill slot is edited', async () => {
    const harness = await RouterTestingHarness.create('/groove');
    const studio = TestBed.inject(StudioStateService);

    // Confirm 4/4 fill labels have no slash pairs and no eyebrow or slot-summary clutter.
    expect(harness.routeNativeElement?.querySelector('p.eyebrow')).toBeNull();
    expect(harness.routeNativeElement?.querySelector('.slot-summary')).toBeNull();
    const fillSelect = harness.routeNativeElement?.querySelector('.fill-controls select') as HTMLSelectElement;
    expect(fillSelect.options[1].textContent?.trim()).toBe('Sixteenth Rock');
    expect(Array.from(fillSelect.options).every(opt => !opt.textContent?.includes(' / '))).toBe(true);

    // Switch to 4-bar fill slot and edit a step -> changing the dropdown opens a modal confirmation dialog.
    const slotButtons = Array.from(harness.routeNativeElement?.querySelectorAll('.pattern-slot .slot-select') ?? []) as HTMLButtonElement[];
    slotButtons[1].click();
    harness.detectChanges();
    expect(studio.activeDrumPatternSlot()).toBe('fill4');
    studio.toggleDrumStep('cowbell', 1);
    const beforeSteps = JSON.stringify(studio.drumFillSlots().fill4.steps);

    fillSelect.value = '6';
    fillSelect.dispatchEvent(new Event('change'));
    harness.detectChanges();
    expect(JSON.stringify(studio.drumFillSlots().fill4.steps)).toBe(beforeSteps);
    const dialog = harness.routeNativeElement?.querySelector('[role="dialog"][aria-label="Confirm groove replacement"]');
    expect(dialog?.textContent).toContain('4-bar fill (bar 4)');

    // Cancel keeps custom steps untouched.
    (dialog?.querySelector('.secondary') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(JSON.stringify(studio.drumFillSlots().fill4.steps)).toBe(beforeSteps);

    // Confirm replaces the slot with template 6 while keeping mixer state intact.
    studio.setDrumVolume({ id: 'cowbell', volume: 77 });
    fillSelect.value = '6';
    fillSelect.dispatchEvent(new Event('change'));
    harness.detectChanges();
    (harness.routeNativeElement?.querySelector('[role="dialog"][aria-label="Confirm groove replacement"] button') as HTMLButtonElement).click();
    harness.detectChanges();

    expect(stepMapToFillEvents(studio.drumFillSlots().fill4.steps, 16)).toEqual(buildDrumFill('4/4', 6));
    expect(studio.drumTracks().find(t => t.id === 'cowbell')?.volume).toBe(77);
  });

  it('round-trips drums.patterns with effects and handles legacy/malformed pattern data', () => {
    const studio = TestBed.inject(StudioStateService);
    studio.setActiveDrumPatternSlot('fill8');
    studio.setFillSlotEnabled('fill8', true);
    studio.clearDrums();
    studio.toggleDrumStep('cowbell', 5);
    studio.setDrumEffects('cowbell', { wet: 42, dry: 58, decaySeconds: 0.9, reverbPreset: 'hall' });

    const serialized = serializeAgSong({
      title: 'Pattern Test',
      key: 'C',
      meter: '4/4',
      tempo: 112,
      notationText: 'C | G | Am | F',
      drumsEnabled: true,
      drumTracks: studio.drumTracks(),
      volume: 80,
      playbackStyle: 'block',
      fill: { fill4Pattern: 1, fill8Pattern: 2, fill16Pattern: 3 },
      drumFillPatterns: studio.serializeDrumFillSlots()
    });

    const parsed = parseAgSongJson(serialized);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.drums.patterns?.fill8?.enabled).toBe(true);
    expect(parsed.value.drums.patterns?.fill8?.steps.cowbell?.[5]).toBe(true);
    expect(parsed.value.drums.tracks.find(t => t.id === 'cowbell')?.effects).toEqual({
      wet: 42, dry: 58, decaySeconds: 0.9, reverbPreset: 'hall'
    });

    // Legacy file without drums.patterns still loads cleanly and seeds from drums.fill.
    const legacy = JSON.parse(serialized);
    delete legacy.drums.patterns;
    const legacyParsed = parseAgSongJson(JSON.stringify(legacy));
    expect(legacyParsed.ok).toBe(true);
    if (legacyParsed.ok) {
      expect(legacyParsed.value.drums.patterns).toBeUndefined();
      studio.applySongFile(legacyParsed.value);
      expect(studio.drumFillSlots().fill8.enabled).toBe(true);
      expect(stepMapToFillEvents(studio.drumFillSlots().fill8.steps, 16)).toEqual(buildDrumFill('4/4', 2));
    }

    // Malformed drums.patterns emits warnings instead of crashing import.
    const malformed = JSON.parse(serialized);
    malformed.drums.patterns = { fill4: { enabled: 'yes', steps: { bogusTrack: [true] } } };
    const malformedParsed = parseAgSongJson(JSON.stringify(malformed));
    expect(malformedParsed.ok).toBe(true);
    if (malformedParsed.ok) {
      expect(malformedParsed.warnings.length).toBeGreaterThan(0);
    }
  });

  it('switches the selected slot to standard on play start and shows active fill grids during fill bars', async () => {
    const harness = await RouterTestingHarness.create('/groove');
    const studio = TestBed.inject(StudioStateService);
    vi.spyOn(studio as unknown as { getAudioContext: () => unknown }, 'getAudioContext').mockReturnValue({});
    vi.spyOn(studio as unknown as { tick: () => void }, 'tick').mockImplementation(() => {});

    studio.setActiveDrumPatternSlot('fill8');
    studio.setFillSlotEnabled('fill4', true);
    studio.clearDrums();
    studio.setActiveDrumPatternSlot('fill4');
    studio.clearDrums();
    studio.toggleDrumStep('crash', 15);
    studio.setActiveDrumPatternSlot('fill8');
    harness.detectChanges();
    expect(studio.displayedDrumPatternSlot()).toBe('fill8');

    // Starting playback immediately selects the standard groove slot.
    studio.startPlayback();
    harness.detectChanges();
    expect(studio.activeDrumPatternSlot()).toBe('standard');
    expect(studio.displayedDrumPatternSlot()).toBe('standard');
    const slotDivs = harness.routeNativeElement?.querySelectorAll('.pattern-slot') ?? [];
    expect(slotDivs[0]?.classList.contains('selected')).toBe(true);

    // Entering bar 4 displays the fill4 grid (not standard) and marks fill4 selected/playing.
    studio.currentBarCount.set(4);
    harness.detectChanges();
    expect(studio.displayedDrumPatternSlot()).toBe('fill4');
    expect(slotDivs[1]?.classList.contains('selected')).toBe(true);
    expect(slotDivs[1]?.classList.contains('playing')).toBe(true);
    expect(studio.activeDrumGridTracks().find(t => t.id === 'crash')?.steps[15]).toBe(true);
    expect(studio.activeDrumGridTracks().find(t => t.id === 'kick')?.steps[0]).toBe(false);

    studio.stopPlayback();
    harness.detectChanges();
    expect(studio.displayedDrumPatternSlot()).toBe('standard');
  });

  it('shows volume and activeness in each drum-row span and toggles its mixer card on click', async () => {
    const harness = await RouterTestingHarness.create('/groove');
    const studio = TestBed.inject(StudioStateService);
    const firstRow = harness.routeNativeElement?.querySelector('.drum-row');
    const label = firstRow?.querySelector('span') as HTMLElement;

    expect(label.textContent?.trim()).toContain('75%');
    expect(label.textContent?.trim()).toContain('Attivo');
    expect(harness.routeNativeElement?.querySelectorAll('app-drum-mixer').length).toBe(0);

    label.click();
    harness.detectChanges();
    expect(firstRow?.querySelectorAll('app-drum-mixer').length).toBe(1);
    expect(label.getAttribute('aria-expanded')).toBe('true');

    studio.setDrumMute({ id: 'kick', muted: true });
    studio.setDrumVolume({ id: 'kick', volume: 42 });
    harness.detectChanges();
    expect(label.textContent?.trim()).toContain('42%');
    expect(label.textContent?.trim()).toContain('Muto');

    label.click();
    harness.detectChanges();
    expect(firstRow?.querySelectorAll('app-drum-mixer').length).toBe(0);
  });
});
