import { Component, ElementRef, inject, effect } from '@angular/core';
import { StudioStateService } from './studio-state.service';

@Component({
  selector: 'app-song',
  templateUrl: './song.component.html'
})
export class SongComponent {
  readonly studio = inject(StudioStateService);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  constructor() {
    effect(() => {
      const isPlaying = this.studio.isPlaying();
      const measureIndex = this.studio.currentMeasureIndex();
      const chordIndex = this.studio.currentChordInMeasureIndex();

      if (!isPlaying) return;

      const scrollNextFrame = typeof window.requestAnimationFrame === 'function'
        ? (callback: FrameRequestCallback) => window.requestAnimationFrame(callback)
        : (callback: FrameRequestCallback) => window.setTimeout(() => callback(performance.now()), 0);

      scrollNextFrame(() => {
        const root = this.elementRef.nativeElement;
        const activeChord = root.querySelector(
          `.measure.active .chord.current[data-chord-index="${chordIndex}"]`
        ) as HTMLElement | null;
        const activeMeasure = root.querySelector(
          `.measure.active[data-measure-index="${measureIndex}"]`
        ) as HTMLElement | null;
        const target = activeChord ?? activeMeasure;

        if (target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        }
      });
    });
  }
}
