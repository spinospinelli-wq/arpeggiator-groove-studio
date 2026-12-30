import { Component, EventEmitter, Input, Output } from '@angular/core';

export type DrumType = 'kick' | 'snare' | 'snareBrush' | 'hihatClosed' | 'hihatOpen' | 'crash' | 'cowbell';

export interface DrumTrack {
  id: DrumType;
  name: string;
  steps: boolean[];
  volume: number;
  muted?: boolean;
  effects?: DrumEffects;
}

export type DrumReverbPreset = 'room' | 'hall' | 'plate';

export interface DrumEffects {
  wet: number;
  dry: number;
  decaySeconds: number;
  reverbPreset: DrumReverbPreset;
}

export interface DrumVolumeChange {
  id: DrumType;
  volume: number;
}

export interface DrumMuteChange {
  id: DrumType;
  muted: boolean;
}

export interface DrumEffectsChange {
  id: DrumType;
  effects: DrumEffects;
}

@Component({
  selector: 'app-drum-mixer',
  standalone: true,
  template: `
    <div [class]="tracks.length === 1 ? 'pt-2 grid grid-cols-1 gap-2' : 'pt-3 grid grid-cols-2 sm:grid-cols-4 gap-3'">
      @for (track of tracks; track track.id) {
        <div class="rounded-xl border border-slate-800 bg-slate-950 p-3">
          <div class="flex justify-between text-xs text-slate-400 mb-2 gap-2">
            <span>{{ track.name.replace(' Drum', '').replace('Hi-Hat', 'HH') }}</span>
            <span [class]="getVolumeClass(track.id)" class="font-mono">{{ track.volume }}%</span>
            <button type="button" class="drum-mute" [class.muted]="track.muted" (click)="toggleMute(track)" [attr.aria-label]="(track.muted ? 'Riattiva ' : 'Silencia ') + track.name">
              {{ track.muted ? 'Muto' : 'Attivo' }}
            </button>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            [value]="track.volume"
            (input)="onVolumeInput(track.id, $event)"
            [class]="getSliderClass(track.id)"
            class="w-full h-1.5 bg-slate-900 rounded-lg appearance-none cursor-pointer"
          />
          <div class="drum-effects">
            <label>Wet {{ track.effects?.wet ?? 0 }}%
              <input type="range" min="0" max="100" [value]="track.effects?.wet ?? 0"
                (input)="onEffectsInput(track, 'wet', $event)" [attr.aria-label]="track.name + ' reverb wet'" />
            </label>
            <label>Dry {{ track.effects?.dry ?? 100 }}%
              <input type="range" min="0" max="100" [value]="track.effects?.dry ?? 100"
                (input)="onEffectsInput(track, 'dry', $event)" [attr.aria-label]="track.name + ' dry level'" />
            </label>
            <label>Decay {{ track.effects?.decaySeconds ?? defaultDecay(track.id) }} s
              <input type="range" min="0.05" max="3" step="0.01" [value]="track.effects?.decaySeconds ?? defaultDecay(track.id)"
                (input)="onEffectsInput(track, 'decaySeconds', $event)" [attr.aria-label]="track.name + ' decay'" />
            </label>
            <label>Reverb preset
              <select [value]="track.effects?.reverbPreset ?? 'room'" (change)="onPresetChange(track, $event)"
                [attr.aria-label]="track.name + ' reverb preset'">
                <option value="room">Room</option><option value="hall">Hall</option><option value="plate">Plate</option>
              </select>
            </label>
          </div>
        </div>
      }
    </div>
  `
})
export class DrumMixerComponent {
  @Input() tracks: DrumTrack[] = [];
  @Output() volumeChange = new EventEmitter<DrumVolumeChange>();
  @Output() muteChange = new EventEmitter<DrumMuteChange>();
  @Output() effectsChange = new EventEmitter<DrumEffectsChange>();

  onVolumeInput(id: DrumType, event: Event): void {
    const volume = parseInt((event.target as HTMLInputElement).value, 10);
    this.volumeChange.emit({ id, volume });
  }

  toggleMute(track: DrumTrack): void {
    this.muteChange.emit({ id: track.id, muted: !track.muted });
  }

  defaultDecay(id: DrumType): number {
    if (id === 'kick') return 0.15;
    if (id === 'crash') return 0.8;
    if (id === 'cowbell') return 0.12;
    return 0.2;
  }

  onEffectsInput(track: DrumTrack, field: 'wet' | 'dry' | 'decaySeconds', event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    const effects = { wet: 0, dry: 100, decaySeconds: this.defaultDecay(track.id), reverbPreset: 'room' as const, ...track.effects };
    effects[field] = field === 'decaySeconds' ? Math.max(0.05, Math.min(3, value)) : Math.max(0, Math.min(100, Math.round(value)));
    this.effectsChange.emit({ id: track.id, effects });
  }

  onPresetChange(track: DrumTrack, event: Event): void {
    const reverbPreset = (event.target as HTMLSelectElement).value as DrumEffects['reverbPreset'];
    const effects = { wet: 0, dry: 100, decaySeconds: this.defaultDecay(track.id), reverbPreset, ...track.effects };
    this.effectsChange.emit({ id: track.id, effects: { ...effects, reverbPreset } });
  }

  getVolumeClass(id: DrumType): string {
    if (id === 'kick') return 'text-rose-400';
    if (id === 'snare' || id === 'snareBrush') return 'text-amber-400';
    if (id === 'hihatOpen') return 'text-cyan-400';
    if (id === 'crash') return 'text-violet-300';
    if (id === 'cowbell') return 'text-yellow-300';
    return 'text-emerald-400';
  }

  getSliderClass(id: DrumType): string {
    if (id === 'kick') return 'accent-rose-400';
    if (id === 'snare' || id === 'snareBrush') return 'accent-amber-400';
    if (id === 'hihatOpen') return 'accent-cyan-400';
    if (id === 'crash') return 'accent-violet-300';
    if (id === 'cowbell') return 'accent-yellow-300';
    return 'accent-emerald-400';
  }
}
