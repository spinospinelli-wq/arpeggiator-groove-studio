import { Component, inject } from '@angular/core';
import { DrumMixerComponent } from './drum-mixer.component';
import { StudioStateService } from './studio-state.service';

@Component({ selector: 'app-groove', imports: [DrumMixerComponent], templateUrl: './groove.component.html' })
export class GrooveComponent {
  readonly studio = inject(StudioStateService);
}
