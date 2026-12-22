import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StudioStateService } from './studio-state.service';

@Component({ selector: 'app-harmony', imports: [FormsModule], templateUrl: './harmony.component.html' })
export class HarmonyComponent {
  readonly studio = inject(StudioStateService);
}
