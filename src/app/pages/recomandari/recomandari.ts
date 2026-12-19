import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router } from '@angular/router';
import { SkiScoreService } from '../../services/ski-score.service';
import { AuthService } from '../../services/auth.service';
import { ResortInsightsService } from '../../services/resort-insights.service';
import { ResortCard } from '../../components/resort-card/resort-card';
import { HERO_MEDIA, RESORT_MEDIA } from '../../data/resort-media';
import { ResortScore, SkillLevel } from '../../models';

const LEVELS: { value: SkillLevel; label: string }[] = [
  { value: 'incepator', label: 'Începător' },
  { value: 'mediu', label: 'Mediu' },
  { value: 'avansat', label: 'Avansat' },
];

/** „Unde schiez azi?” (T17) – clasamentul SkiScore, cu fotografia și datele din spatele fiecărui scor. */
@Component({
  selector: 'app-recomandari',
  imports: [DecimalPipe, MatButtonModule, MatProgressBarModule, ResortCard],
  templateUrl: './recomandari.html',
  styleUrl: './recomandari.scss',
})
export class RecomandariPage {
  private score = inject(SkiScoreService);
  private auth = inject(AuthService);
  private router = inject(Router);
  protected insights = inject(ResortInsightsService).insights;

  protected hero = HERO_MEDIA;
  protected media = RESORT_MEDIA;
  protected levels = LEVELS;
  protected level = signal<SkillLevel>(this.auth.user()?.skillLevel ?? 'incepator');
  protected results = signal<ResortScore[]>([]);
  protected loading = signal(false);
  protected message = signal('');
  /** Poziția folosită la ultima recomandare – o trimitem hărții pentru traseu. */
  private origin: { lat: number; lon: number } | null = null;
  protected levelLabel = computed(() => LEVELS.find((l) => l.value === this.level())!.label.toLowerCase());

  run() {
    this.message.set('');
    this.loading.set(true);
    navigator.geolocation.getCurrentPosition(
      async (g) => {
        try {
          this.origin = { lat: g.coords.latitude, lon: g.coords.longitude };
          const res = await this.score.rank(this.level(), this.origin);
          this.results.set(res);
          if (!res.length) this.message.set(`Nicio stațiune nu are acum pârtii deschise pentru nivelul ${this.levelLabel()}.`);
        } catch {
          this.message.set('Recomandarea nu a putut fi calculată. Verifică conexiunea și încearcă din nou.');
        } finally {
          this.loading.set(false);
        }
      },
      () => {
        this.loading.set(false);
        this.message.set('Nu avem acces la locația ta. Permite accesul la locație din browser, ca să calculăm timpul de drum.');
      },
      { timeout: 15000 },
    );
  }

  /** Cele cinci criterii ale scorului, toate pe scala „mai mult = mai bine”. */
  factors(r: ResortScore) {
    const c = r.components;
    return [
      { label: 'Pârtii potrivite', value: c.p, weight: 35 },
      { label: 'Aglomerație mică', value: 1 - c.a, weight: 25 },
      { label: 'Cozi scurte', value: 1 - c.c, weight: 15 },
      { label: 'Zăpadă', value: c.z, weight: 15 },
      { label: 'Drum scurt', value: 1 - c.t, weight: 10 },
    ];
  }

  travel(min: number) {
    const h = Math.floor(min / 60);
    return h ? `${h} h ${min % 60} min` : `${min} min`;
  }

  /** Lungimea arcului (din 2πr = 289) pentru inelul scorului. */
  arc(score: number) {
    return (289 * Math.max(0, Math.min(100, score))) / 100;
  }

  openMap() {
    this.router.navigate(['/harta']);
  }

  /** „Du-mă acolo”: harta desenează traseul de la poziția ta până la stațiune. */
  goTo(resortId: string) {
    const from = this.origin ? `${this.origin.lat.toFixed(5)},${this.origin.lon.toFixed(5)}` : undefined;
    this.router.navigate(['/harta'], { queryParams: { route: resortId, from } });
  }
}
