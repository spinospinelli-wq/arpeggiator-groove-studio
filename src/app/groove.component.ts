import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DrumMixerComponent, DrumType } from './drum-mixer.component';
import { DrumFillPattern, DrumFillSlot, DrumMeter, DrumPatternSlot } from './drum-groove';
import { DRUM_GROOVE_PRESETS, DrumGroovePreset } from './drum-presets';
import { StudioStateService } from './studio-state.service';

interface PatternSlotOption {
  id: DrumPatternSlot;
  label: string;
  shortLabel: string;
  fillSlot?: DrumFillSlot;
}

type PendingReplacement =
  | { kind: 'preset'; targetSlot: 'standard'; preset: DrumGroovePreset; label: string }
  | { kind: 'fill'; targetSlot: DrumFillSlot; pattern: DrumFillPattern; label: string };

const PATTERN_SLOTS: readonly PatternSlotOption[] = [
  { id: 'standard', label: 'Standard groove', shortLabel: 'Standard' },
  { id: 'fill4', label: '4-bar fill (bar 4)', shortLabel: '4-bar fill', fillSlot: 'fill4' },
  { id: 'fill8', label: '8-bar fill (bar 8)', shortLabel: '8-bar fill', fillSlot: 'fill8' },
  { id: 'fill16', label: '16-bar fill (bar 16)', shortLabel: '16-bar fill', fillSlot: 'fill16' }
];

const FILL_TEMPLATE_NAMES: Record<DrumMeter, Record<DrumFillPattern, string>> = {
  '4/4': {
    0: 'No fill',
    1: 'Sixteenth Rock',
    2: 'Double Kick',
    3: 'Cowbell Build',
    4: 'Rock Tom Run',
    5: 'Linear Snare',
    6: 'Bonham Stair',
    7: 'Disco Backdraft'
  },
  '12/8': {
    0: 'No fill',
    1: 'Triplet Gallop',
    2: 'Snare-Kick Triplets',
    3: 'Shuffle Accents',
    4: 'Galloping Kick',
    5: '12/8 Linear',
    6: 'Cowbell Triplets',
    7: 'Gospel Turnaround'
  }
};

@Component({
  selector: 'app-groove',
  imports: [DrumMixerComponent, FormsModule],
  templateUrl: './groove.component.html',
  host: { '(document:keydown.escape)': 'cancelApply()' }
})
export class GrooveComponent {
  readonly studio = inject(StudioStateService);
  readonly presets = DRUM_GROOVE_PRESETS;
  readonly patternSlots = PATTERN_SLOTS;
  readonly fillTemplateRows: readonly { slot: DrumFillSlot; title: string }[] = [
    { slot: 'fill4', title: '4-bar fill' },
    { slot: 'fill8', title: '8-bar fill' },
    { slot: 'fill16', title: '16-bar fill' }
  ];

  readonly selectedPresetId = signal('rock-44');
  readonly selectedPreset = computed(
    () => this.presets.find(preset => preset.id === this.selectedPresetId()) ?? this.presets[0]
  );
  readonly fillTemplateOptions = computed(() => {
    const names = FILL_TEMPLATE_NAMES[this.studio.timeSignature()];
    return ([0, 1, 2, 3, 4, 5, 6, 7] as const).map(value => ({ value, label: names[value] }));
  });
  readonly pendingApply = signal<PendingReplacement | null>(null);
  readonly expandedTrackId = signal<DrumType | null>(null);

  toggleTrackMixer(trackId: DrumType): void {
    this.expandedTrackId.update(current => current === trackId ? null : trackId);
  }

  selectSlot(slot: DrumPatternSlot): void {
    this.pendingApply.set(null);
    this.studio.setActiveDrumPatternSlot(slot);
  }

  toggleFillSlot(slot: DrumFillSlot, event: Event): void {
    event.stopPropagation();
    const enabled = !this.studio.drumFillSlots()[slot].enabled;
    this.studio.setFillSlotEnabled(slot, enabled);
  }

  isFillEnabled(slot: DrumFillSlot): boolean {
    return this.studio.drumFillSlots()[slot].enabled;
  }

  onPresetChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const preset = this.presets.find(item => item.id === select.value);
    if (!preset) return;

    if (this.studio.isDrumPatternDirty('standard')) {
      select.value = this.selectedPresetId();
      this.pendingApply.set({
        kind: 'preset',
        targetSlot: 'standard',
        preset,
        label: `${preset.name} (${preset.meter})`
      });
      return;
    }

    this.applyPresetChoice(preset);
  }

  onFillTemplateChange(slot: DrumFillSlot, event: Event): void {
    const select = event.target as HTMLSelectElement;
    const value = Number(select.value);
    const pattern = (value >= 0 && value <= 7 ? value : 0) as DrumFillPattern;

    if (pattern !== 0 && this.studio.isDrumPatternDirty(slot)) {
      select.value = String(this.currentFillValue(slot));
      this.pendingApply.set({
        kind: 'fill',
        targetSlot: slot,
        pattern,
        label: FILL_TEMPLATE_NAMES[this.studio.timeSignature()][pattern]
      });
      return;
    }

    this.studio.applyFillTemplateToSlot(pattern, slot);
  }

  cancelApply(): void {
    this.pendingApply.set(null);
  }

  confirmApply(): void {
    const pending = this.pendingApply();
    if (!pending) return;
    if (pending.kind === 'preset') {
      this.applyPresetChoice(pending.preset);
    } else {
      this.studio.applyFillTemplateToSlot(pending.pattern, pending.targetSlot);
    }
    this.pendingApply.set(null);
  }

  slotLabel(slot: DrumPatternSlot): string {
    return this.patternSlots.find(item => item.id === slot)?.label ?? slot;
  }

  currentFillValue(slot: DrumFillSlot): DrumFillPattern {
    if (slot === 'fill4') return this.studio.fill4Pattern();
    if (slot === 'fill8') return this.studio.fill8Pattern();
    return this.studio.fill16Pattern();
  }

  private applyPresetChoice(preset: DrumGroovePreset): void {
    this.selectedPresetId.set(preset.id);
    if (this.studio.timeSignature() !== preset.meter) {
      this.studio.setTimeSignature(preset.meter);
    }
    this.studio.applyDrumPresetToSlot(preset, 'standard');
  }
}
