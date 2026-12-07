import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { SkiScoreService } from '../../services/ski-score.service';
import { AuthService } from '../../services/auth.service';
import { ResortScore, SkillLevel } from '../../models';

/** „Unde schiez azi?” (T17) – top 3 stațiuni după SkiScore. Traseul pe hartă vine în T18. */
@Component({
  selector: 'app-recomandari',
  imports: [FormsModule, MatButtonModule, MatSelectModule, MatProgressBarModule],
  template: `
    <div class="wrap">
      <h2>Unde schiez azi?</h2>
      <div class="row">
        <mat-select [(ngModel)]="level" class="sel">
          <mat-option value="incepator">Începător</mat-option>
          <mat-option value="mediu">Mediu</mat-option>
          <mat-option value="avansat">Avansat</mat-option>
        </mat-select>
        <button mat-flat-button (click)="run()" [disabled]="loading()">Recomandă din poziția mea</button>
      </div>
      @if (loading()) { <mat-progress-bar mode="indeterminate" /> }
      @if (message()) { <p class="msg">{{ message() }}</p> }
      @for (r of results(); track r.resort.id; let i = $index) {
        <div class="card">
          <div class="score">{{ r.score }}</div>
          <div>
            <h3>{{ i + 1 }}. {{ r.resort.name }}</h3>
            <p>{{ r.explanation }}</p>
          </div>
        </div>
      }
    </div>
  `,
  styles: `.wrap{max-width:760px;margin:24px auto;padding:0 16px}.row{display:flex;gap:12px;align-items:center;margin-bottom:12px}
           .sel{width:180px}.card{display:flex;gap:16px;align-items:center;border:1px solid #dde3ea;border-radius:10px;padding:12px 16px;margin:10px 0;background:#fff}
           .score{font-size:28px;font-weight:700;color:#1f4e79;min-width:56px;text-align:center}.msg{color:#555}`,
})
export class RecomandariPage {
  private score = inject(SkiScoreService);
  private auth = inject(AuthService);

  level: SkillLevel = this.auth.user()?.skillLevel ?? 'incepator';
  protected results = signal<ResortScore[]>([]);
  protected loading = signal(false);
  protected message = signal('');

  run() {
    this.message.set('');
    this.loading.set(true);
    navigator.geolocation.getCurrentPosition(
      async (g) => {
        try {
          const res = await this.score.rank(this.level, { lat: g.coords.latitude, lon: g.coords.longitude });
          this.results.set(res);
          if (!res.length) this.message.set('Nicio stațiune nu are pârtii deschise pentru nivelul tău.');
        } finally {
          this.loading.set(false);
        }
      },
      () => { this.loading.set(false); this.message.set('Nu am putut obține poziția. Permite accesul la locație.'); },
    );
  }
}
