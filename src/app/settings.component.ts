import { Component, inject } from '@angular/core';
import { StudioStateService } from './studio-state.service';
@Component({ selector: 'app-settings', templateUrl: './settings.component.html' })
export class SettingsComponent { readonly studio = inject(StudioStateService); }
