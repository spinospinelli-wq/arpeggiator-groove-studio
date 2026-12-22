import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DrumMixerComponent } from './drum-mixer.component';
import { StudioStateService } from './studio-state.service';

@Component({ selector: 'app-groove', imports: [DrumMixerComponent, FormsModule], templateUrl: './groove.component.html' })
export class GrooveComponent {
  readonly studio = inject(StudioStateService);
}
