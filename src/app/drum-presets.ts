import { DrumTrack, DrumType } from './drum-mixer.component';
import { createEmptyPatternSteps, DRUM_TRACK_IDS, DrumMeter, DrumPatternSteps, stepCountForMeter } from './drum-groove';

export type DrumGrooveStyle =
  | 'straight'
  | 'hard-rock'
  | 'shuffle'
  | 'four-floor'
  | 'funk'
  | 'bossa'
  | 'reggae'
  | 'disco'
  | 'pop'
  | 'blues'
  | 'swing'
  | 'ballad';

export interface DrumGroovePreset {
  id: string;
  name: string;
  style: DrumGrooveStyle;
  meter: DrumMeter;
  description: string;
  steps: Partial<Record<DrumType, readonly number[]>>;
}

const preset = (
  id: string,
  name: string,
  style: DrumGroovePreset['style'],
  meter: DrumMeter,
  description: string,
  steps: Partial<Record<DrumType, readonly number[]>>
): DrumGroovePreset => ({ id, name, style, meter, description, steps });

/**
 * Original step-grid arrangements based on widely taught generic groove forms:
 * 4/4 backbeat rock, four-on-the-floor, and triplet shuffle/12/8 feel.
 * No recordings, proprietary MIDI, or transcribed song performances are bundled.
 * Reference descriptions consulted: drumpracticepro.com/learn/grooves,
 * bangthedrumschool.com/guide/4-4-drum-beats/, and
 * drumhelper.com/learning-drums/shuffle-grooves-and-drum-beats/.
 */
export const DRUM_GROOVE_PRESETS: readonly DrumGroovePreset[] = [
  preset('rock-44', 'Straight rock', 'straight', '4/4', 'Eighth-note hi-hat, kick on 1 and 3, snare on 2 and 4.', {
    kick: [0, 8], snare: [4, 12], hihatClosed: [0, 2, 4, 6, 8, 10, 12, 14]
  }),
  preset('hard-rock-44', 'Hard rock', 'hard-rock', '4/4', 'Driving kick pickups with a firm backbeat and steady eighths.', {
    kick: [0, 3, 8, 11], snare: [4, 12], hihatClosed: [0, 2, 4, 6, 8, 10, 12, 14], crash: [0]
  }),
  preset('shuffle-44', 'Shuffle', 'shuffle', '4/4', 'Triplet-lilt shuffle approximation on the available 16-step 4/4 grid.', {
    kick: [0, 8], snare: [4, 12], hihatClosed: [0, 3, 4, 7, 8, 11, 12, 15]
  }),
  preset('four-floor-44', 'Four-on-the-floor', 'four-floor', '4/4', 'Kick on all four quarter-note beats, with backbeat and offbeat hats.', {
    kick: [0, 4, 8, 12], snare: [4, 12], hihatClosed: [0, 2, 4, 6, 8, 10, 12, 14], hihatOpen: [6, 14]
  }),
  preset('funk-44', 'Funk', 'funk', '4/4', 'Syncopated 16th-note kick and ghosted snare under steady 16th hi-hats.', {
    kick: [0, 3, 6, 10, 14], snare: [4, 12], snareBrush: [7, 9, 15], hihatClosed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
  }),
  preset('bossa-44', 'Bossa nova', 'bossa', '4/4', 'Anticipated surdo kick with cross-stick brush clave and steady eighth hats.', {
    kick: [0, 5, 8, 13], snareBrush: [3, 6, 11, 14], hihatClosed: [0, 2, 4, 6, 8, 10, 12, 14]
  }),
  preset('reggae-44', 'Reggae one-drop', 'reggae', '4/4', 'Laid-back one-drop kick and snare on beat 3 with offbeat skank hats.', {
    kick: [8], snare: [8], snareBrush: [12], hihatClosed: [2, 6, 10], hihatOpen: [14]
  }),
  preset('disco-44', 'Disco', 'disco', '4/4', 'Four-on-the-floor kick with alternating closed and open offbeat hi-hats.', {
    kick: [0, 4, 8, 12], snare: [4, 12], hihatClosed: [0, 4, 8, 12], hihatOpen: [2, 6, 10, 14]
  }),
  preset('pop-44', 'Pop rock', 'pop', '4/4', 'Clean radio backbeat with syncopated kick pickups and 16th hat lift.', {
    kick: [0, 6, 8, 14], snare: [4, 12], hihatClosed: [0, 2, 4, 6, 8, 11, 12, 14]
  }),
  preset('rock-128', '12/8 slow rock', 'straight', '12/8', 'Rolling triplet pulse, kick on pulses 1 and 3, snare on 2 and 4.', {
    kick: [0, 6], snare: [3, 9], hihatClosed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  }),
  preset('shuffle-128', '12/8 shuffle', 'shuffle', '12/8', 'Triplet subdivision with a straight-shuffle backbeat.', {
    kick: [0, 6], snare: [3, 9], snareBrush: [2, 5, 8, 11], hihatClosed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  }),
  preset('hard-rock-128', '12/8 hard rock', 'hard-rock', '12/8', 'Heavy triplet groove with extra kick accents and backbeat.', {
    kick: [0, 2, 6, 8], snare: [3, 9], hihatClosed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], crash: [0]
  }),
  preset('four-floor-128', '12/8 four-pulse', 'four-floor', '12/8', 'Kick on each of the four dotted-quarter pulses with triplet hats.', {
    kick: [0, 3, 6, 9], snare: [3, 9], hihatClosed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  }),
  preset('blues-push-128', '12/8 blues push', 'blues', '12/8', 'Slow blues triplet groove with push kicks into beats 1 and 3.', {
    kick: [0, 5, 6, 11], snare: [3, 9], snareBrush: [2, 8], hihatClosed: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  }),
  preset('swing-128', '12/8 jazz swing', 'swing', '12/8', 'Compound swing ride skip pattern with feather kick and brush comping.', {
    kick: [0, 6], snare: [3, 9], snareBrush: [2, 8, 11], hihatClosed: [0, 2, 3, 5, 6, 8, 9, 11], hihatOpen: [3, 9]
  }),
  preset('soul-ballad-128', '12/8 soul ballad', 'ballad', '12/8', 'Soulful 12/8 ballad with push kick and open-hat triplet lifts.', {
    kick: [0, 5, 6], snare: [3, 9], hihatClosed: [0, 1, 2, 3, 4, 6, 7, 8, 9, 10], hihatOpen: [5, 11]
  })
];

export function presetsForMeter(meter: DrumMeter): DrumGroovePreset[] {
  return DRUM_GROOVE_PRESETS.filter(item => item.meter === meter).map(item => ({ ...item, steps: { ...item.steps } }));
}

/** Adapt one groove grid to another meter without changing its hit density unnecessarily. */
export function adaptDrumSteps(steps: readonly boolean[], targetLength: number): boolean[] {
  if (targetLength <= 0) return [];
  if (steps.length === targetLength) return [...steps];
  if (steps.length === 0) return Array(targetLength).fill(false);

  const adapted = Array(targetLength).fill(false) as boolean[];
  steps.forEach((active, index) => {
    if (active) adapted[Math.round(index * targetLength / steps.length) % targetLength] = true;
  });
  return adapted;
}

export function adaptPatternStepsMap(
  steps: Partial<Record<DrumType, readonly boolean[]>>,
  targetLength: number,
  trackIds: readonly DrumType[] = DRUM_TRACK_IDS
): DrumPatternSteps {
  const adapted = createEmptyPatternSteps(targetLength, trackIds);
  for (const id of trackIds) {
    const source = steps[id];
    adapted[id] = source ? adaptDrumSteps(source, targetLength) : Array(Math.max(0, targetLength)).fill(false) as boolean[];
  }
  return adapted;
}

export function stepsForDrumPreset(
  source: DrumGroovePreset,
  targetMeter: DrumMeter,
  trackIds: readonly DrumType[] = DRUM_TRACK_IDS
): DrumPatternSteps {
  const sourceLength = stepCountForMeter(source.meter);
  const targetLength = stepCountForMeter(targetMeter);
  const rawSteps = createEmptyPatternSteps(sourceLength, trackIds);
  for (const id of trackIds) {
    (source.steps[id] ?? []).forEach(index => {
      if (index >= 0 && index < sourceLength) rawSteps[id][index] = true;
    });
  }
  return adaptPatternStepsMap(rawSteps, targetLength, trackIds);
}

export function tracksForDrumPreset(
  source: DrumGroovePreset,
  currentTracks: readonly DrumTrack[],
  targetMeter: DrumMeter
): DrumTrack[] {
  const trackIds = currentTracks.map(track => track.id);
  const presetSteps = stepsForDrumPreset(source, targetMeter, trackIds);
  return currentTracks.map(track => ({
    ...track,
    steps: [...presetSteps[track.id]]
  }));
}
