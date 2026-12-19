import { Routes } from '@angular/router';
import { SongComponent } from './song.component';
import { HarmonyComponent } from './harmony.component';
import { GrooveComponent } from './groove.component';
import { LibraryComponent } from './library.component';
import { SettingsComponent } from './settings.component';

export const appRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'song' },
  { path: 'song', component: SongComponent, title: 'Canzone - Arpeggiator & Groove Studio' },
  { path: 'harmony', component: HarmonyComponent, title: 'Armonia - Arpeggiator & Groove Studio' },
  { path: 'groove', component: GrooveComponent, title: 'Groove - Arpeggiator & Groove Studio' },
  { path: 'library', component: LibraryComponent, title: 'Library - Arpeggiator & Groove Studio' },
  { path: 'settings', component: SettingsComponent, title: 'Impostazioni - Arpeggiator & Groove Studio' },
  { path: '**', redirectTo: 'song' }
];
