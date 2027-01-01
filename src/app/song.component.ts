import { Component, ElementRef, HostListener, computed, effect, inject, signal } from '@angular/core';
import { StudioStateService } from './studio-state.service';

@Component({
  selector: 'app-song',
  templateUrl: './song.component.html'
})
export class SongComponent {
  readonly studio = inject(StudioStateService);
  readonly copyStatus = signal('');
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly measuresPerRow = signal(this.getMeasuresPerRow());
  readonly notationRows = computed(() => {
    const measures = this.studio.songMeasures();
    const rowSize = this.measuresPerRow();
    return Array.from({ length: Math.ceil(measures.length / rowSize) }, (_, rowIndex) => {
      const start = rowIndex * rowSize;
      return {
        firstMeasure: start + 1,
        measures: measures.slice(start, start + rowSize).map((measure, index) => ({
          measure,
          index: start + index
        }))
      };
    });
  });

  constructor() {
    effect(() => {
      const isPlaying = this.studio.isPlaying();
       const measureIndex = this.studio.currentMeasureIndex();
       const chordIndex = this.studio.currentChordInMeasureIndex();
       const expanded = this.studio.expandedMeasures();
       const sourceMeasureIndex = expanded.length > 0
         ? expanded[measureIndex % expanded.length]?.sourceMeasureIndex
         : measureIndex;

       if (!isPlaying) return;

       const scrollNextFrame = typeof window.requestAnimationFrame === 'function'
         ? (callback: FrameRequestCallback) => window.requestAnimationFrame(callback)
         : (callback: FrameRequestCallback) => window.setTimeout(() => callback(performance.now()), 0);

       scrollNextFrame(() => {
         scrollNextFrame(() => {
           const root = this.elementRef.nativeElement;
           const activeChord = root.querySelector(
             `.measure.active .chord.current[data-chord-index="${chordIndex}"]`
           ) as HTMLElement | null;
           const activeMeasure = root.querySelector(
             `.measure.active[data-measure-index="${sourceMeasureIndex}"]`
           ) as HTMLElement | null;
           const target = activeChord ?? activeMeasure;

           if (!target) return;

           const header = document.querySelector<HTMLElement>('.app-header');
           const nav = document.querySelector<HTMLElement>('.app-nav');
           const stickyBottom = Math.max(
             header?.getBoundingClientRect().bottom ?? 0,
             nav?.getBoundingClientRect().bottom ?? 0
           ) + 8;
           const rect = target.getBoundingClientRect();

           if (rect.top < stickyBottom || rect.bottom > window.innerHeight) {
             const nextScroll = rect.top + window.scrollY - stickyBottom;
             window.scrollTo({ top: Math.max(0, nextScroll), behavior: 'smooth' });
           }
         });
       });
    });
  }

  async copyNotation(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.studio.chordProgressionStr());
      this.copyStatus.set('Notazione copiata.');
    } catch {
      this.copyStatus.set('Impossibile copiare la notazione.');
    }
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    this.measuresPerRow.set(this.getMeasuresPerRow());
  }

  getMeasureHarmonyLabel(chords: string[]): string {
    return chords
      .map(chord => this.studio.harmonyForChord(chord).romanNumeral)
      .join(' · ');
  }

  private getMeasuresPerRow(): 4 | 8 {
    return typeof window !== 'undefined' && window.innerWidth >= 900 ? 8 : 4;
  }
}
