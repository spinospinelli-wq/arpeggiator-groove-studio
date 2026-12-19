import { Component, EventEmitter, Input, Output } from '@angular/core';

export type DrumType = 'kick' | 'snare' | 'hihatClosed' | 'hihatOpen';

export interface DrumTrack {
  id: DrumType;
  name: string;
  steps: boolean[];
  volume: number;
}

export interface DrumVolumeChange {
  id: DrumType;
  volume: number;
}

@Component({
  selector: 'app-drum-mixer',
  standalone: true,
  template: `
    <div class="pt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
      @for (track of tracks; track track.id) {
        <div class="rounded-xl border border-slate-800 bg-slate-950 p-3">
          <div class="flex justify-between text-xs text-slate-400 mb-2">
            <span>{{ track.name.replace(' Drum', '').replace('Hi-Hat', 'HH') }}</span>
            <span [class]="getVolumeClass(track.id)" class="font-mono">{{ track.volume }}%</span>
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
        </div>
      }
    </div>
  `
})
export class DrumMixerComponent {
  @Input() tracks: DrumTrack[] = [];
  @Output() volumeChange = new EventEmitter<DrumVolumeChange>();

  onVolumeInput(id: DrumType, event: Event): void {
    const volume = parseInt((event.target as HTMLInputElement).value, 10);
    this.volumeChange.emit({ id, volume });
  }

  getVolumeClass(id: DrumType): string {
    if (id === 'kick') return 'text-rose-400';
    if (id === 'snare') return 'text-amber-400';
    if (id === 'hihatOpen') return 'text-cyan-400';
    return 'text-emerald-400';
  }

  getSliderClass(id: DrumType): string {
    if (id === 'kick') return 'accent-rose-400';
    if (id === 'snare') return 'accent-amber-400';
    if (id === 'hihatOpen') return 'accent-cyan-400';
    return 'accent-emerald-400';
  }
}
