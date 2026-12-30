import { Component, inject } from '@angular/core';
import { RecentSession, StudioStateService } from './studio-state.service';
import { fileNameForTitle, serializeAgSong } from './song-file';

interface FilePickerHandle {
  getFile(): Promise<File>;
}

interface SaveFilePickerHandle {
  createWritable(): Promise<{ write(data: string | Blob): Promise<void>; close(): Promise<void> }>;
}

@Component({
  selector: 'app-library',
  templateUrl: './library.component.html'
})
export class LibraryComponent {
  readonly studio = inject(StudioStateService);
  status = '';
  warnings: string[] = [];
  errors: string[] = [];

  onTitleInput(event: Event): void {
    this.studio.setTitle((event.target as HTMLInputElement).value);
  }

  onKeyInput(event: Event): void {
    this.studio.setKey((event.target as HTMLInputElement).value);
  }

  newSong(): void {
    this.status = 'Nuova canzone pronta.';
    this.warnings = [];
    this.errors = [];
    this.studio.newSong();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) void this.openFile(file);
    input.value = '';
  }

  openNative(): void {
    const input = document.querySelector<HTMLInputElement>('#song-file-input');
    if (!input) {
      this.errors = ['Controllo file non disponibile.'];
      return;
    }
    input.click();
  }

  async openFile(file: File): Promise<void> {
    this.status = '';
    this.warnings = [];
    this.errors = [];
    if (!file.name.toLowerCase().endsWith('.json')) {
      this.errors = ['Seleziona un file JSON .groove.json o .json.'];
      return;
    }

    try {
      const source = await file.text();
      const result = this.studio.parseAndApplySong(source);
      if (!result.ok) {
        this.errors = result.errors;
        return;
      }
      this.warnings = result.warnings;
      this.status = `Canzone caricata: ${file.name}`;
    } catch {
      this.errors = ['Il file non può essere letto.'];
    }
  }

  saveNative(): void {
    const source = this.createExportSource();
    const blob = new Blob([source], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileNameForTitle(this.studio.title());
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.status = 'Canzone esportata come download.';
    this.errors = [];
  }

  restore(session: RecentSession): void {
    this.studio.restoreRecentSession(session);
    this.status = `Recuperata: ${session.title}`;
    this.warnings = [];
    this.errors = [];
  }

  clearRecents(): void {
    this.studio.clearRecentSessions();
    this.status = 'Cronologia recupero cancellata.';
  }

  private createExportSource(): string {
    return serializeAgSong({
      title: this.studio.title(),
      key: this.studio.key(),
      meter: this.studio.timeSignature(),
      tempo: this.studio.bpm(),
      notationText: this.studio.chordProgressionStr(),
      drumsEnabled: this.studio.drumsEnabled(),
      drumTracks: this.studio.drumTracks(),
      volume: this.studio.volume(),
      playbackStyle: this.studio.playbackStyle(),
      omitRoot: this.studio.omitChordRoot(),
      counterDisplayMode: this.studio.counterDisplayMode(),
      fill: {
        fill4Pattern: this.studio.fill4Pattern(),
        fill8Pattern: this.studio.fill8Pattern(),
        fill16Pattern: this.studio.fill16Pattern()
      },
      drumFillPatterns: this.studio.serializeDrumFillSlots()
    });
  }
}
