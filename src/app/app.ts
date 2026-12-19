import { ChangeDetectionStrategy, Component, OnDestroy, computed, effect, signal } from '@angular/core';
import { DrumMixerComponent, DrumTrack, DrumType, DrumVolumeChange } from './drum-mixer.component';

// --- CHORD DICTIONARY & PARSER LOGIC ---
const NOTE_TO_SEMITONE: Record<string, number> = {
  'C': 0, 'B#': 0,
  'C#': 1, 'DB': 1,
  'D': 2,
  'D#': 3, 'EB': 3,
  'E': 4, 'F#': 4,
  'F': 5, 'E#': 5,
  'GB': 6,
  'G': 7,
  'G#': 8, 'AB': 8,
  'A': 9,
  'A#': 10, 'BB': 10,
  'B': 11, 'CB': 11
};

const CHORD_INTERVALS: Record<string, number[]> = {
  '': [0, 4, 7],         // Major
  'maj': [0, 4, 7],
  'm': [0, 3, 7],        // Minor
  'min': [0, 3, 7],
  '-': [0, 3, 7],
  '7': [0, 4, 7, 10],     // Dominant 7th
  'dom7': [0, 4, 7, 10],
  '7b9': [0, 4, 7, 10, 13], // Dominant 7th flat 9
  '7♭9': [0, 4, 7, 10, 13],
  'dom7b9': [0, 4, 7, 10, 13],
  'dom7♭9': [0, 4, 7, 10, 13],
  'maj7': [0, 4, 7, 11],  // Major 7th
  'm7': [0, 3, 7, 10],    // Minor 7th
  'min7': [0, 3, 7, 10],
  'dim': [0, 3, 6],       // Diminished
  'dim7': [0, 3, 6, 9],
  'sus4': [0, 5, 7],
  'sus2': [0, 2, 7],
  '5': [0, 7]            // Power chord
};

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function parseChord(chordStr: string, omitRootForFlatNinth = false): number[] {
  if (!chordStr) return [60, 64, 67];
  const cleaned = chordStr.trim();
  const match = cleaned.match(/^([A-Ga-g][#b]?)(.*)$/);
  if (!match) return [60, 64, 67];

  const rootName = match[1].toUpperCase();
  const quality = match[2].trim().toLowerCase();

  const baseSemitone = NOTE_TO_SEMITONE[rootName] !== undefined ? NOTE_TO_SEMITONE[rootName] : 0;
  const intervals = CHORD_INTERVALS[quality] !== undefined ? CHORD_INTERVALS[quality] : [0, 4, 7];
  const isDominantFlatNinth = ['7b9', '7♭9', 'dom7b9', 'dom7♭9'].includes(quality);

  let baseMidi = 60 + baseSemitone;
  if (baseMidi < 53) baseMidi += 12;

  const notes = intervals.map(interval => baseMidi + interval);
  return omitRootForFlatNinth && isDominantFlatNinth ? notes.slice(1) : notes;
}

function midiToNoteName(midi: number): string {
  const name = NOTE_NAMES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

interface Preset {
  label: string;
  code: string;
}

// Struct to represent a measure containing 1, 2, or 4 chords
interface Measure {
  chords: string[];
}

@Component({
  selector: 'app-root',
  imports: [DrumMixerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-slate-950">
      
      <!-- Top Navigation Header -->
      <header class="border-b border-slate-800 bg-slate-900/60 backdrop-blur-md sticky top-0 z-50">
        <div class="max-w-6xl mx-auto px-4 py-4 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <svg class="w-6 h-6 text-white fill-current" viewBox="0 0 24 24">
                <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
              </svg>
            </div>
            <div>
              <h1 class="text-xl font-bold tracking-tight bg-gradient-to-r from-cyan-400 to-indigo-300 bg-clip-text text-transparent">
                Arpeggiator & Groove Studio (Angular)
              </h1>
              <p class="text-xs text-slate-400">Sintetizzatore Sequencer & Drum Machine in Tempo Reale</p>
            </div>
          </div>

          <!-- Transport Buttons -->
          <div class="flex items-center gap-3 bg-slate-900 px-4 py-2 rounded-2xl border border-slate-800 shadow-inner">
            <button
              (click)="togglePlay()"
              [class]="isPlaying() 
                ? 'flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg active:scale-95 cursor-pointer bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/25 ring-2 ring-amber-400'
                : 'flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg active:scale-95 cursor-pointer bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 shadow-cyan-500/25'"
            >
              @if (isPlaying()) {
                <svg class="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                <span>Pausa</span>
              } @else {
                <svg class="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                <span>Riproduci</span>
              }
            </button>
            <button
              (click)="stopPlayback()"
              class="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium px-4 py-2.5 rounded-xl transition-all border border-slate-700 active:scale-95 cursor-pointer"
            >
              <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M6 6h12v12H6z"/></svg>
              <span>Stop</span>
            </button>
          </div>
        </div>
      </header>

      <!-- Main Studio Content -->
      <main class="max-w-6xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-3 gap-6 flex-grow w-full">
        
        <!-- Left 2 Columns: Controls & Progression Input & Drum Machine -->
        <div class="lg:col-span-2 space-y-6">
          
          <!-- Chord Progression Editor -->
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
            <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
              <label htmlFor="chordInput" class="text-xs font-semibold tracking-wider text-slate-300 uppercase flex items-center gap-2">
                <svg class="w-4 h-4 text-cyan-400 fill-none stroke-current stroke-2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 100-6 3 3 0 000 6z" />
                </svg>
                Sequenza Accordi (Battute separate da |)
              </label>
              <!-- Presets -->
              <div class="flex flex-wrap gap-2">
                @for (preset of presets; track preset.label) {
                  <button
                    (click)="chordProgressionStr.set(preset.code)"
                    class="text-xs bg-slate-800 hover:bg-slate-700 text-cyan-400 px-2.5 py-1 rounded-lg border border-slate-700 transition cursor-pointer"
                  >
                    {{ preset.label }}
                  </button>
                }
              </div>
            </div>

            <input
              id="chordInput"
              type="text"
              [value]="chordProgressionStr()"
              (input)="onChordInput($event)"
              class="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-lg font-mono text-cyan-300 focus:outline-none focus:border-cyan-400 transition shadow-inner"
              placeholder="es. F | Bb C | F | Eb7 Dm Gm C7b9 D7b9"
            />
            <p class="text-xs text-slate-400 mt-2">
              Usa <code class="text-cyan-400 bg-slate-950 px-1 py-0.5 rounded border border-slate-800">|</code> per separare le battute. Gli accordi nella stessa battuta dividono la battuta corrente ({{ timeSignature() }}) in parti uguali.
            </p>

            <!-- Active Progression Cards grouped by Measure -->
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              @for (measure of parsedMeasuresList(); track measureIdx; let measureIdx = $index) {
                <div
                  [class]="(isPlaying() && (currentMeasureIndex() % parsedMeasuresList().length === measureIdx))
                    ? 'p-3 rounded-xl border transition-all bg-cyan-500/10 border-cyan-400 shadow-md shadow-cyan-500/10 scale-105'
                    : 'p-3 rounded-xl border transition-all bg-slate-950 border-slate-800'"
                >
                  <span class="text-[10px] text-slate-500 block uppercase font-mono mb-1">Battuta {{ measureIdx + 1 }}</span>
                  <div class="flex gap-1 justify-center items-center">
                    @for (chord of measure.chords; track chordIdx; let chordIdx = $index) {
                      <span 
                        [class]="(isPlaying() && (currentMeasureIndex() % parsedMeasuresList().length === measureIdx) && (currentChordInMeasureIndex() === chordIdx))
                          ? 'px-2 py-1 rounded font-mono font-bold text-sm bg-cyan-400 text-slate-950 shadow'
                          : 'px-2 py-1 rounded font-mono font-bold text-sm bg-slate-900 text-cyan-300 border border-slate-800'"
                      >
                        {{ chord }}
                      </span>
                    }
                  </div>
                </div>
              }
            </div>
          </div>

          <!-- DRUM MACHINE STEP SEQUENCER -->
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-4">
            <div class="flex justify-between items-center">
              <h2 class="text-xs font-semibold tracking-wider text-slate-300 uppercase flex items-center gap-2">
                <svg class="w-4 h-4 text-emerald-400 fill-none stroke-current stroke-2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2V7h4V3h-6z" />
                </svg>
                Drum Machine ({{ meterStepCount() }}-Step {{ timeSignature() }} Beat)
              </h2>

              <div class="flex items-center gap-3">
                <div class="flex rounded-lg border border-slate-700 p-0.5" role="group" aria-label="Time signature">
                  <button
                    (click)="setTimeSignature('4/4')"
                    [attr.aria-pressed]="timeSignature() === '4/4'"
                    [class]="timeSignature() === '4/4' ? 'text-xs px-2.5 py-1 rounded-md bg-cyan-500/20 text-cyan-300' : 'text-xs px-2.5 py-1 rounded-md text-slate-400 hover:text-slate-200'"
                  >4/4</button>
                  <button
                    (click)="setTimeSignature('12/8')"
                    [attr.aria-pressed]="timeSignature() === '12/8'"
                    [class]="timeSignature() === '12/8' ? 'text-xs px-2.5 py-1 rounded-md bg-cyan-500/20 text-cyan-300' : 'text-xs px-2.5 py-1 rounded-md text-slate-400 hover:text-slate-200'"
                  >12/8</button>
                </div>
                <button
                  (click)="toggleDrums()"
                  [class]="drumsEnabled()
                    ? 'text-xs px-3 py-1.5 rounded-lg border font-semibold transition border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                    : 'text-xs px-3 py-1.5 rounded-lg border font-semibold transition border-slate-800 bg-slate-950 text-slate-500 hover:text-slate-300'"
                >
                  {{ drumsEnabled() ? 'Batteria Attiva' : 'Batteria Disattivata' }}
                </button>
                <button
                  (click)="clearDrums()"
                  class="text-xs text-slate-400 hover:text-slate-200 underline cursor-pointer"
                >
                  Reset Beat
                </button>
              </div>
            </div>

            <!-- Drum Steps Grid -->
            <div class="space-y-3 pt-2">
              @for (track of drumTracks(); track track.id) {
                <div class="flex flex-col sm:flex-row sm:items-center gap-2">
                  <span class="w-28 text-xs font-mono font-medium text-slate-400 shrink-0">{{ track.name }}</span>
                  
                  <div class="grid gap-1 flex-grow bg-slate-950 p-1.5 rounded-xl border border-slate-800/80" [style.grid-template-columns]="'repeat(' + meterStepCount() + ', minmax(0, 1fr))'">
                    @for (stepState of track.steps; track $index) {
                      <button
                        (click)="toggleDrumStep(track.id, $index)"
                        [class]="getDrumStepClass(track.id, $index)"
                        [title]="track.name + ' - Step ' + ($index + 1)"
                      ></button>
                    }
                  </div>
                </div>
              }
            </div>

            <!-- Drum Mixer -->
            <app-drum-mixer
              [tracks]="drumTracks()"
              (volumeChange)="setDrumVolume($event)"
            />
          </div>

          <!-- Controls Section -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
            
            <!-- Tempo & Timing Panel -->
            <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
              <h2 class="text-xs font-semibold tracking-wider text-slate-300 uppercase flex items-center gap-2">
                <svg class="w-4 h-4 text-cyan-400 fill-none stroke-current stroke-2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Tempo e Ritmo
              </h2>

              <div>
                <div class="flex justify-between text-sm mb-2">
                  <span class="text-slate-400">Velocità (BPM • {{ timeSignature() === '12/8' ? 'semiminima puntata' : 'semiminima' }})</span>
                  <span class="font-mono font-bold text-cyan-400">{{ bpm() }}</span>
                </div>
                <input
                  type="range"
                  min="40"
                  max="240"
                  [value]="bpm()"
                  (input)="onBpmInput($event)"
                  class="w-full h-2 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
              </div>

              <div>
                <div class="flex justify-between text-sm mb-2">
                  <span class="text-slate-400">Durata Nota (Gate / Sustain)</span>
                  <span class="font-mono text-cyan-400">{{ gateLength() }}%</span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="100"
                  [value]="gateLength()"
                  (input)="onGateInput($event)"
                  class="w-full h-2 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
              </div>
            </div>

            <!-- Pattern & Style Settings -->
            <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
              <h2 class="text-xs font-semibold tracking-wider text-slate-300 uppercase flex items-center gap-2">
                <svg class="w-4 h-4 text-cyan-400 fill-none stroke-current stroke-2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                </svg>
                Stile di Esecuzione
              </h2>

              <div>
                <label class="text-sm text-slate-400 block mb-2">Modalità di Riproduzione</label>
                <select
                  [value]="playbackStyle()"
                  (change)="onPlaybackStyleChange($event)"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-cyan-400 transition cursor-pointer"
                >
                  <option value="block">Accordi Continui (Pad / Block Chords)</option>
                  <option value="up">Arpeggio Ascendente (Up)</option>
                  <option value="down">Arpeggio Discendente (Down)</option>
                  <option value="updown">Arpeggio Saliscendi (Up-Down)</option>
                  <option value="random">Arpeggio Casuale (Random)</option>
                  <option value="fingerpick">Arpeggio Fingerpicked</option>
                </select>
              </div>

              <div>
                <label class="text-sm text-slate-400 block mb-2">Suddivisione Nota</label>
                <div class="grid grid-cols-2 gap-2">
                  <button
                    (click)="subdivision.set(8)"
                    [class]="subdivision() === 8
                      ? 'py-2 px-3 rounded-xl border text-sm font-medium transition border-cyan-400 bg-cyan-500/10 text-cyan-300 cursor-pointer'
                      : 'py-2 px-3 rounded-xl border text-sm font-medium transition border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 cursor-pointer'"
                  >
                    8th (Crome)
                  </button>
                  <button
                    (click)="subdivision.set(16)"
                    [class]="subdivision() === 16
                      ? 'py-2 px-3 rounded-xl border text-sm font-medium transition border-cyan-400 bg-cyan-500/10 text-cyan-300 cursor-pointer'
                      : 'py-2 px-3 rounded-xl border text-sm font-medium transition border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 cursor-pointer'"
                  >
                    16th (Semicrome)
                  </button>
                </div>
              </div>

              <label class="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-950 p-3 text-sm text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  [checked]="simplifiedJazzVoicing()"
                  (change)="onSimplifiedJazzVoicingChange($event)"
                  class="mt-0.5 accent-cyan-400"
                />
                <span>
                  <span class="block font-medium text-slate-200">Voicing Jazz Semplificato</span>
                  <span class="block text-xs text-slate-500 mt-1">Omette la fondamentale negli accordi 7♭9 senza cambiare lo stile di esecuzione.</span>
                </span>
              </label>

              <div>
                <label class="text-sm text-slate-400 block mb-2">Forma d'Onda Synth</label>
                <select
                  [value]="waveform()"
                  (change)="onWaveformChange($event)"
                  class="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-cyan-400 transition cursor-pointer"
                >
                  <option value="sawtooth">Sawtooth (Brillante / Pluck)</option>
                  <option value="sine">Sine (Morbido / Flauto)</option>
                  <option value="triangle">Triangle (Caldo / Organo)</option>
                  <option value="square">Square (Chiptune / Retro)</option>
                </select>
              </div>
            </div>

          </div>
        </div>

        <!-- Right Column: Visualizer & Sound Controls -->
        <div class="space-y-6 flex flex-col">
          
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl flex-grow flex flex-col justify-between">
            <div>
              <h2 class="text-xs font-semibold tracking-wider text-slate-300 uppercase mb-4 flex items-center gap-2">
                <svg class="w-4 h-4 text-cyan-400 fill-none stroke-current stroke-2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                Monitor & Visualizzatore
              </h2>

              <!-- Current Playing Chord -->
              <div class="bg-slate-950 border border-slate-800 rounded-xl p-4 text-center mb-6 shadow-inner">
                <span class="text-[10px] text-slate-500 uppercase tracking-widest block mb-1">Stato Corrente</span>
                <div class="text-3xl font-extrabold text-cyan-400 font-mono">
                  {{ activeChordDisplay() }}
                </div>
                <div class="text-xs text-slate-400 mt-1 font-mono">
                  Stile: {{ playbackStyle() === 'block' ? 'Accordo Continuo' : 'Arpeggio (' + playbackStyle() + ')' }}
                </div>
              </div>

              <!-- Notes Breakdown -->
              <div class="space-y-3 mb-6">
                <span class="text-xs text-slate-400 uppercase tracking-wider block">Note dell'Accordo Attuale</span>
                <div class="flex flex-wrap gap-2">
                  @if (activeMidiNotes().length > 0) {
                    @for (midi of activeMidiNotes(); track $index) {
                      <div
                        [class]="(highlightedNote() === midi || playbackStyle() === 'block')
                          ? 'flex-1 min-w-[50px] py-2 px-3 rounded-lg text-center font-mono text-sm border transition-all bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-md shadow-cyan-500/20 scale-105'
                          : 'flex-1 min-w-[50px] py-2 px-3 rounded-lg text-center font-mono text-sm border transition-all bg-slate-950 border-slate-800 text-slate-400'"
                      >
                        {{ formatMidi(midi) }}
                      </div>
                    }
                  } @else {
                    <div class="text-xs text-slate-600 font-mono italic">Avvia la riproduzione per visualizzare</div>
                  }
                </div>
              </div>

              <!-- Mini Visual Keyboard -->
              <div class="space-y-2">
                <span class="text-[10px] text-slate-500 uppercase tracking-widest block">Tastiera Pitch</span>
                <div class="relative flex h-16 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                  @for (midi of keyboardWhiteKeys(); track midi) {
                    <div
                      [class]="getKeyboardKeyClass(midi)"
                      [title]="formatMidi(midi)"
                    ></div>
                  }
                  @for (midi of keyboardBlackKeys(); track midi) {
                    <div
                      [class]="getKeyboardKeyClass(midi)"
                      [style.left]="getKeyboardBlackKeyLeft(midi)"
                      [title]="formatMidi(midi)"
                    ></div>
                  }
                </div>
              </div>
            </div>

            <!-- Sound Shaping Controls -->
            <div class="mt-8 pt-6 border-t border-slate-800/80 space-y-4">
              <div>
                <div class="flex justify-between text-xs mb-1">
                  <span class="text-slate-400">Filtro Cutoff (Frequenza)</span>
                  <span class="text-cyan-400 font-mono">{{ filterCutoff() }} Hz</span>
                </div>
                <input
                  type="range"
                  min="200"
                  max="10000"
                  step="100"
                  [value]="filterCutoff()"
                  (input)="onCutoffInput($event)"
                  class="w-full h-2 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
              </div>

              <div>
                <div class="flex justify-between text-xs mb-1">
                  <span class="text-slate-400">Volume Principale</span>
                  <span class="text-cyan-400 font-mono">{{ volume() }}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  [value]="volume()"
                  (input)="onVolumeInput($event)"
                  class="w-full h-2 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
              </div>
            </div>

          </div>

        </div>

      </main>

      <!-- Footer -->
      <footer class="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
        Arpeggiator & Groove Studio • Web Audio Synthesizer (Angular Standalone)
      </footer>

    </div>
  `
})
export class App implements OnDestroy {
  // App Signals (State)
  chordProgressionStr = signal<string>('F | Bb | F | Eb7');
  bpm = signal<number>(120);
  timeSignature = signal<'4/4' | '12/8'>('4/4');
  subdivision = signal<number>(8);
  playbackStyle = signal<string>('up');
  simplifiedJazzVoicing = signal<boolean>(false);
  waveform = signal<OscillatorType>('sawtooth');
  filterCutoff = signal<number>(2500);
  gateLength = signal<number>(80);
  volume = signal<number>(80);

  // Drum Machine Signals
  drumsEnabled = signal<boolean>(true);
  drumTracks = signal<DrumTrack[]>([
    { id: 'kick', name: 'Kick Drum', steps: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false], volume: 75 },
    { id: 'snare', name: 'Snare Drum', steps: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false], volume: 50 },
    { id: 'hihatClosed', name: 'Closed Hi-Hat', steps: [true, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true], volume: 45 },
    { id: 'hihatOpen', name: 'Open Hi-Hat', steps: [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false], volume: 50 }
  ]);

  // Playback Signals
  isPlaying = signal<boolean>(false);
  currentMeasureIndex = signal<number>(0);
  currentChordInMeasureIndex = signal<number>(0);
  currentStep = signal<number>(0); // Global step 0-15 (16th notes per bar)
  activeMidiNotes = signal<number[]>([]);
  highlightedNote = signal<number | null>(null);

  // Presets
  presets: Preset[] = [
    { label: 'Blues in F', code: 'F | Bb | F | Eb7' },
    { label: 'Pop Standard', code: 'C | Am | F | G G7' },
    { label: 'Jazz ii-V-I', code: 'Dm7 G7 | Cmaj7 | Dm7 G7 | Cmaj7' },
    { label: 'Quick Turnaround', code: 'C Am | F G | C Am | F G7' }
  ];

  // Two-octave C-to-C keyboard range, shifted to include every note in the active chord.
  keyboardKeys = computed(() => {
    const notes = this.activeMidiNotes();
    const lowestNote = notes.length > 0 ? Math.min(...notes) : 48;
    const startMidi = Math.max(0, Math.floor(lowestNote / 12) * 12);
    return Array.from({ length: 25 }, (_, index) => startMidi + index);
  });
  keyboardWhiteKeys = computed(() => this.keyboardKeys().filter(midi => !this.isBlackKey(midi)));
  keyboardBlackKeys = computed(() => this.keyboardKeys().filter(midi => this.isBlackKey(midi)));

  // Audio Context & Timer
  private audioCtx: AudioContext | null = null;
  private timerId: number | null = null;

  // Derived Computed Signals
  parsedMeasuresList = computed<Measure[]>(() => {
    return this.chordProgressionStr()
      .split('|')
      .map(m => m.trim())
      .filter(Boolean)
      .map(m => ({
        chords: m.split(/\s+/).filter(Boolean)
      }));
  });

  meterStepCount = computed(() => this.timeSignature() === '12/8' ? 12 : 16);

  activeChordDisplay = computed(() => {
    if (!this.isPlaying()) return 'Pronto';
    const measures = this.parsedMeasuresList();
    if (measures.length === 0) return '-';
    const mIdx = this.currentMeasureIndex() % measures.length;
    const measure = measures[mIdx];
    if (!measure || measure.chords.length === 0) return '-';
    const cIdx = this.currentChordInMeasureIndex() % measure.chords.length;
    return measure.chords[cIdx] || '-';
  });

  constructor() {
    effect(() => {
      const isPlaying = this.isPlaying();
      const bpm = this.bpm();
      const timeSignature = this.timeSignature();

      if (isPlaying && this.timerId !== null) {
        this.resetTimer(bpm, timeSignature);
      }
    });
  }

  ngOnDestroy(): void {
    this.stopPlayback();
  }

  formatMidi(midi: number): string {
    return midiToNoteName(midi);
  }

  // Handle inputs
  onChordInput(e: Event): void {
    const val = (e.target as HTMLInputElement).value;
    this.chordProgressionStr.set(val);
  }

  onBpmInput(e: Event): void {
    const val = parseInt((e.target as HTMLInputElement).value, 10);
    this.bpm.set(val);
  }

  onGateInput(e: Event): void {
    const val = parseInt((e.target as HTMLInputElement).value, 10);
    this.gateLength.set(val);
  }

  onCutoffInput(e: Event): void {
    const val = parseInt((e.target as HTMLInputElement).value, 10);
    this.filterCutoff.set(val);
  }

  onVolumeInput(e: Event): void {
    const val = parseInt((e.target as HTMLInputElement).value, 10);
    this.volume.set(val);
  }

  onPlaybackStyleChange(e: Event): void {
    const val = (e.target as HTMLSelectElement).value;
    this.playbackStyle.set(val);
  }

  onSimplifiedJazzVoicingChange(e: Event): void {
    this.simplifiedJazzVoicing.set((e.target as HTMLInputElement).checked);
  }

  onWaveformChange(e: Event): void {
    const val = (e.target as HTMLSelectElement).value as OscillatorType;
    this.waveform.set(val);
  }

  // Drum Machine Controls
  toggleDrums(): void {
    this.drumsEnabled.update(v => !v);
  }

  toggleDrumStep(trackId: DrumType, stepIndex: number): void {
    this.drumTracks.update(tracks => {
      return tracks.map(t => {
        if (t.id === trackId) {
          const newSteps = [...t.steps];
          newSteps[stepIndex] = !newSteps[stepIndex];
          return { ...t, steps: newSteps };
        }
        return t;
      });
    });
  }

  clearDrums(): void {
    this.drumTracks.update(tracks => {
      return tracks.map(t => ({ ...t, steps: new Array(this.meterStepCount()).fill(false) }));
    });
  }

  setTimeSignature(timeSignature: '4/4' | '12/8'): void {
    if (this.timeSignature() === timeSignature) return;
    const oldStepCount = this.meterStepCount();
    const newStepCount = timeSignature === '12/8' ? 12 : 16;
    this.drumTracks.update(tracks => tracks.map(track => {
      const steps = new Array(newStepCount).fill(false);
      track.steps.forEach((active, index) => {
        if (active) steps[Math.round(index * newStepCount / oldStepCount) % newStepCount] = true;
      });
      return { ...track, steps };
    }));
    this.timeSignature.set(timeSignature);
    this.currentStep.set(0);
  }

  getDrumVolume(trackId: DrumType): number {
    return this.drumTracks().find(track => track.id === trackId)?.volume ?? 0;
  }

  setDrumVolume(change: DrumVolumeChange): void {
    const volume = Math.max(0, Math.min(100, change.volume));
    this.drumTracks.update(tracks => tracks.map(track =>
      track.id === change.id ? { ...track, volume } : track
    ));
  }

  getDrumStepClass(trackId: DrumType, stepIndex: number): string {
    const track = this.drumTracks().find(t => t.id === trackId);
    const active = track ? track.steps[stepIndex] : false;
    const ticksPerDrumStep = this.getTicksPerDrumStep();
    const drumStep = Math.floor(this.currentStep() / ticksPerDrumStep) % this.meterStepCount();
    const isCurrentStep = this.isPlaying() && drumStep === stepIndex;

    let activeColorClass = 'bg-emerald-500 shadow-md shadow-emerald-500/40';
    if (trackId === 'kick') activeColorClass = 'bg-rose-500 shadow-md shadow-rose-500/40';
    if (trackId === 'snare') activeColorClass = 'bg-amber-400 shadow-md shadow-amber-400/40';
    if (trackId === 'hihatOpen') activeColorClass = 'bg-cyan-400 shadow-md shadow-cyan-400/40';

    if (active && isCurrentStep) {
      return `h-7 rounded transition-all ring-2 ring-white scale-105 ${activeColorClass}`;
    }
    if (active) {
      return `h-7 rounded transition-all ${activeColorClass}`;
    }
    if (isCurrentStep) {
      return 'h-7 rounded transition-all bg-slate-700 border border-slate-500';
    }
    return 'h-7 rounded transition-all bg-slate-900 border border-slate-800 hover:border-slate-700';
  }

  // Keyboard helpers
  private isBlackKey(midi: number): boolean {
    return [1, 3, 6, 8, 10].includes(midi % 12);
  }

  getKeyboardBlackKeyLeft(midi: number): string {
    const whiteKeys = this.keyboardWhiteKeys();
    const whiteKeysBefore = whiteKeys.filter(key => key < midi).length;
    return `${(whiteKeysBefore / whiteKeys.length) * 100}%`;
  }

  getKeyboardKeyClass(midi: number): string {
    const activeNotes = this.activeMidiNotes();
    const isNoteInChord = activeNotes.includes(midi);
    const highlighted = this.highlightedNote();
    const isBlock = this.playbackStyle() === 'block';
    const isCurrentActive = highlighted === midi || (isBlock && isNoteInChord);
    const isBlack = this.isBlackKey(midi);

    if (isBlack) {
      if (isCurrentActive) {
        return 'absolute top-0 z-20 h-2/3 w-[4.2%] -translate-x-1/2 rounded-b border border-cyan-200 bg-cyan-400 shadow-lg shadow-cyan-400/50';
      }
      if (isNoteInChord) {
        return 'absolute top-0 z-20 h-2/3 w-[4.2%] -translate-x-1/2 rounded-b border border-indigo-300 bg-indigo-500';
      }
      return 'absolute top-0 z-20 h-2/3 w-[4.2%] -translate-x-1/2 rounded-b border border-slate-950 bg-slate-800';
    }

    if (isCurrentActive) {
      return 'relative z-0 flex-1 h-full border-r border-cyan-200 bg-cyan-400 shadow-inner';
    }
    if (isNoteInChord) {
      return 'relative z-0 flex-1 h-full border-r border-indigo-200 bg-indigo-300';
    }
    return 'relative z-0 flex-1 h-full border-r border-slate-300 bg-slate-100';
  }

  // Audio Context initialization
  private getAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtxClass();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  // Drum Synthesizer Engine
  private playDrumSound(type: DrumType): void {
    if (!this.drumsEnabled()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    const volumes: Record<DrumType, number> = {
      kick: (this.getDrumVolume('kick') / 100) * 0.75,
      snare: (this.getDrumVolume('snare') / 100) * 0.5,
      hihatClosed: (this.getDrumVolume('hihatClosed') / 100) * 0.45,
      hihatOpen: (this.getDrumVolume('hihatOpen') / 100) * 0.5
    };
    const vol = volumes[type];

    switch (type) {
      case 'kick': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.setValueAtTime(120, now);
        osc.frequency.exponentialRampToValueAtTime(0.01, now + 0.15);

        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
        break;
      }
      case 'snare': {
        const bufferSize = ctx.sampleRate * 0.2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(1000, now);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(vol * 0.8, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);

        noise.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(ctx.destination);

        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(50, now + 0.1);

        oscGain.gain.setValueAtTime(vol * 0.6, now);
        oscGain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);

        osc.connect(oscGain);
        oscGain.connect(ctx.destination);

        noise.start(now);
        osc.start(now);
        noise.stop(now + 0.2);
        osc.stop(now + 0.12);
        break;
      }
      case 'hihatClosed': {
        const bufferSize = ctx.sampleRate * 0.05;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(7000, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(vol * 0.4, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        noise.start(now);
        noise.stop(now + 0.06);
        break;
      }
      case 'hihatOpen': {
        const bufferSize = ctx.sampleRate * 0.25;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(6000, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(vol * 0.45, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        noise.start(now);
        noise.stop(now + 0.26);
        break;
      }
    }
  }

  // Sound Synth Engine
  private playSound(midiNotes: number | number[], isBlockChord: boolean, durationMs: number): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const currentVol = (this.volume() / 100) * 0.25;
    const cutoff = this.filterCutoff();
    const wave = this.waveform();
    const now = ctx.currentTime;
    const durationSec = durationMs / 1000;

    const notesToPlay = Array.isArray(midiNotes) ? midiNotes : [midiNotes];

    notesToPlay.forEach(midi => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = wave;
      osc.frequency.setValueAtTime(440 * Math.pow(2, (midi - 69) / 12), now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, now);
      filter.Q.setValueAtTime(2, now);

      if (isBlockChord) {
        const attack = Math.min(0.08, durationSec * 0.2);
        const release = Math.min(0.2, durationSec * 0.4);
        
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(currentVol / notesToPlay.length, now + attack);
        gain.gain.setValueAtTime(currentVol / notesToPlay.length, now + durationSec - release);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      } else {
        const release = Math.min(0.35, durationSec * 1.2);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(currentVol, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + release);
      }

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + durationSec + 0.1);
    });
  }

  private getArpeggioNote(midiNotes: number[], pattern: string, step: number): number {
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
        let idx = step % cycle;
        if (idx >= sorted.length) idx = cycle - idx;
        return sorted[idx];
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

  private getTicksPerMeasure(timeSignature = this.timeSignature()): number {
    return timeSignature === '12/8' ? 24 : 16;
  }

  private getTicksPerDrumStep(): number {
    return this.getTicksPerMeasure() / this.meterStepCount();
  }

  private getTickIntervalMs(bpm = this.bpm(), timeSignature = this.timeSignature()): number {
    const subdivisionsPerBeat = timeSignature === '12/8' ? 6 : 4;
    return (60000 / bpm) / subdivisionsPerBeat;
  }

  private getSynthTickStride(subdivision = this.subdivision()): number {
    return subdivision === 8 ? 2 : 1;
  }

  // Sequencer tick logic
  private tick(): void {
    const rawMeasures = this.parsedMeasuresList();
    if (rawMeasures.length === 0) return;

    const measureIndex = this.currentMeasureIndex() % rawMeasures.length;
    const currentMeasure = rawMeasures[measureIndex];
    const chords = currentMeasure.chords.length > 0 ? currentMeasure.chords : ['C'];
    const numChords = chords.length;

    const gate = this.gateLength();
    const drumStepCount = this.meterStepCount();
    const ticksPerDrumStep = this.getTicksPerDrumStep();
    const totalStepsInMeasure = this.getTicksPerMeasure();
    const synthTickStride = this.getSynthTickStride();
    const barStep = this.currentStep() % totalStepsInMeasure;
    const drumPatternStep = Math.floor(barStep / ticksPerDrumStep);
    const synthPosition = Math.floor(barStep / synthTickStride);
    const synthPositionsPerMeasure = totalStepsInMeasure / synthTickStride;
    const isSynthTick = barStep % synthTickStride === 0;

    const getChordIndexAt = (position: number): number =>
      Math.min(numChords - 1, Math.floor(position * numChords / synthPositionsPerMeasure));

    const chordSubIndex = getChordIndexAt(synthPosition);
    this.currentChordInMeasureIndex.set(chordSubIndex);

    const style = this.playbackStyle();
    const currentChordStr = chords[chordSubIndex];
    const midiNotes = parseChord(currentChordStr, this.simplifiedJazzVoicing());
    this.activeMidiNotes.set(midiNotes);

    if (barStep % ticksPerDrumStep === 0) {
      this.drumTracks().forEach(track => {
        if (track.steps[drumPatternStep]) {
          this.playDrumSound(track.id);
        }
      });
    }

    const isBlock = style === 'block';
    const stepDurationMs = this.getTickIntervalMs();
    const playDurationMs = stepDurationMs * synthTickStride * (gate / 100);

    let chordStartPosition = 0;
    for (let position = 0; position <= synthPosition; position++) {
      if (getChordIndexAt(position) === chordSubIndex) {
        chordStartPosition = position;
        break;
      }
    }
    const chordStartTick = chordStartPosition * synthTickStride;
    const stepInsideChord = barStep - chordStartTick;

    if (isBlock) {
      if (isSynthTick && stepInsideChord === 0) {
        let chordEndPosition = synthPositionsPerMeasure;
        for (let position = chordStartPosition + 1; position < synthPositionsPerMeasure; position++) {
          if (getChordIndexAt(position) !== chordSubIndex) {
            chordEndPosition = position;
            break;
          }
        }
        const ticksPerChord = (chordEndPosition - chordStartPosition) * synthTickStride;
        const fullChordDurationMs = stepDurationMs * ticksPerChord * (gate / 100);
        this.playSound(midiNotes, true, fullChordDurationMs);
        this.highlightedNote.set(null);
      }
    } else if (isSynthTick) {
      const synthStepInsideChord = Math.floor(stepInsideChord / synthTickStride);
      const noteToPlay = this.getArpeggioNote(midiNotes, style, synthStepInsideChord);
      this.highlightedNote.set(noteToPlay);
      this.playSound(noteToPlay, false, playDurationMs);
    }

    let nextStep = this.currentStep() + 1;
    let nextMeasureIndex = measureIndex;

    if (nextStep >= totalStepsInMeasure) {
      nextStep = 0;
      nextMeasureIndex = (measureIndex + 1) % rawMeasures.length;
    }

    this.currentStep.set(nextStep);
    this.currentMeasureIndex.set(nextMeasureIndex);
  }

  // Transport Control Methods
  togglePlay(): void {
    if (this.isPlaying()) {
      this.stopPlayback();
    } else {
      this.startPlayback();
    }
  }

  startPlayback(): void {
    this.getAudioContext();
    this.isPlaying.set(true);
    this.currentStep.set(0);
    this.currentMeasureIndex.set(0);
    this.currentChordInMeasureIndex.set(0);

    const intervalMs = this.getTickIntervalMs();

    this.tick();
    this.timerId = window.setInterval(() => this.tick(), intervalMs);
  }

  stopPlayback(): void {
    this.isPlaying.set(false);
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.highlightedNote.set(null);
  }

  private resetTimer(bpm: number, timeSignature: '4/4' | '12/8'): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
    }
    const intervalMs = this.getTickIntervalMs(bpm, timeSignature);
    this.timerId = window.setInterval(() => this.tick(), intervalMs);
  }
}