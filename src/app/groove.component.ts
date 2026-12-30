import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DrumMixerComponent } from './drum-mixer.component';
import { DrumFillPattern } from './drum-groove';
import { DRUM_GROOVE_PRESETS, DrumGroovePreset } from './drum-presets';
import { StudioStateService } from './studio-state.service';

@Component({ selector: 'app-groove', imports: [DrumMixerComponent, FormsModule], templateUrl: './groove.component.html' })
export class GrooveComponent {
  readonly studio = inject(StudioStateService);
  readonly presets = DRUM_GROOVE_PRESETS;
  readonly selectedPresetId = signal('rock-44');
  readonly selectedPreset = computed(() => this.presets.find(preset => preset.id === this.selectedPresetId()) ?? this.presets[0]);
  readonly pendingApply = signal<DrumGroovePreset | null>(null);

  requestApply(): void { this.pendingApply.set(this.selectedPreset()); }
  cancelApply(): void { this.pendingApply.set(null); }
  confirmApply(): void {
    const preset = this.pendingApply();
    if (!preset) return;
    this.studio.applyDrumPreset(preset);
    this.pendingApply.set(null);
  }
  previewPreset(): void {
    const preset = this.selectedPreset();
    if (!this.studio.isPreviewingDrumPreset()) this.studio.previewDrumPreset(preset);
    else this.studio.stopDrumPresetPreview();
  }
  previewFill(pattern: DrumFillPattern): void {
    if (this.studio.isPreviewingDrumPreset()) this.studio.stopDrumPresetPreview();
    else this.studio.previewDrumFill(pattern);
  }
}
