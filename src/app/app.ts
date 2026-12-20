import { ChangeDetectionStrategy, Component, OnDestroy, ViewEncapsulation, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { StudioStateService } from './studio-state.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './app.css',
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="app-shell">
      <header class="app-header">
        <div class="brand">
          <div class="brand-mark">♪</div>
          <div>
            <h1>Arpeggiator &amp; Groove Studio</h1>
            <p>Synth &amp; Drum Machine</p>
          </div>
        </div>
        <div class="top-row">
          <div class="header-controls">
            <div class="beat-indicator" [class.playing]="studio.isPlaying()" aria-label="Indicatore battito">
              @for (beat of [1, 2, 3, 4]; track beat) {
                <span [class.active]="studio.isPlaying() && studio.currentBeat() === beat">{{ beat }}</span>
              }
            </div>
            <div class="total-bar-counter" [class.playing]="studio.isPlaying()" aria-label="Total bar counter">
              Bar {{ studio.currentBarCount() }}
            </div>
            <div class="tempo-control" aria-label="Controllo tempo">
              <button type="button" class="tempo-step" (click)="studio.adjustTempo(-10)" aria-label="Diminuisci tempo di 10 BPM">−10</button>
              <input
                class="tempo-number"
                type="number"
                min="40"
                max="240"
                [value]="studio.bpm()"
                (input)="onTempoInput($event)"
                aria-label="Tempo in BPM"
              />
              <span class="tempo-unit">BPM</span>
              <input
                class="tempo-slider"
                type="range"
                min="40"
                max="240"
                [value]="studio.bpm()"
                (input)="onTempoInput($event)"
                aria-label="Regola tempo"
              />
              <button type="button" class="tempo-step" (click)="studio.adjustTempo(10)" aria-label="Aumenta tempo di 10 BPM">+10</button>
            </div>
            <button type="button" class="transport" [class.playing]="studio.isPlaying()" (click)="studio.togglePlay()">
              {{ studio.isPlaying() ? 'Pausa' : 'Riproduci' }}
            </button>
          </div>
        </div>
      </header>

      <nav class="app-nav" aria-label="Navigazione principale">
        <a routerLink="/song" routerLinkActive="active">Canzone</a>
        <a routerLink="/harmony" routerLinkActive="active">Armonia</a>
        <a routerLink="/groove" routerLinkActive="active">Groove</a>
        <a routerLink="/library" routerLinkActive="active">Library</a>
        <a routerLink="/settings" routerLinkActive="active">Impostazioni</a>
      </nav>

      <main class="app-content"><router-outlet /></main>
    </div>
  `
})
export class App implements OnDestroy {
  readonly studio = inject(StudioStateService);

  onTempoInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = Number(input.value);
    if (Number.isFinite(value)) this.studio.setTempo(value);
  }

  ngOnDestroy(): void {
    this.studio.stopPlayback();
  }
}