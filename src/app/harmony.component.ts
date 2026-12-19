import { Component, inject } from '@angular/core';
import { StudioStateService } from './studio-state.service';

@Component({ selector: 'app-harmony', templateUrl: './harmony.component.html' })
export class HarmonyComponent {
  readonly studio = inject(StudioStateService);
}
