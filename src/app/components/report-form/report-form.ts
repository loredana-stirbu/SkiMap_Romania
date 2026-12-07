import { Component, effect, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { GisService } from '../../services/gis.service';
import { ReportService } from '../../services/report.service';
import { environment } from '../../../environments/environment';
import { ReportType, SnowType } from '../../models';

/** Formularul de raport (T10) – poziție din GPS sau din click pe hartă, validare spațială (T12). */
@Component({
  selector: 'app-report-form',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="form">
      <p class="pos">
        @if (pos(); as p) { Poziție: {{ p.lat.toFixed(4) }}, {{ p.lon.toFixed(4) }} }
        @else { Se caută poziția GPS… sau dați click pe hartă. }
      </p>
      <mat-form-field>
        <mat-label>Tip raport</mat-label>
        <mat-select formControlName="type">
          <mat-option value="coada">Coadă la instalație</mat-option>
          <mat-option value="aglomeratie">Aglomerație pe pârtie</mat-option>
          <mat-option value="zapada">Condiții zăpadă</mat-option>
          <mat-option value="pericol">Pericol / obstacol</mat-option>
        </mat-select>
      </mat-form-field>
      <mat-form-field>
        <mat-label>Aglomerație (1–5)</mat-label>
        <input matInput type="number" min="1" max="5" formControlName="crowdLevel" />
      </mat-form-field>
      @if (form.value.type === 'coada') {
        <mat-form-field>
          <mat-label>Minute de așteptare</mat-label>
          <input matInput type="number" min="0" max="180" formControlName="waitMinutes" />
        </mat-form-field>
      }
      @if (form.value.type === 'zapada') {
        <mat-form-field>
          <mat-label>Tip zăpadă</mat-label>
          <mat-select formControlName="snowType">
            <mat-option value="pudra">Pudră</mat-option>
            <mat-option value="batuta">Bătută</mat-option>
            <mat-option value="gheata">Gheață</mat-option>
            <mat-option value="umeda">Umedă</mat-option>
          </mat-select>
        </mat-form-field>
      }
      <mat-form-field>
        <mat-label>Comentariu (opțional)</mat-label>
        <textarea matInput maxlength="200" formControlName="comment"></textarea>
      </mat-form-field>
      @if (error()) { <p class="error">{{ error() }}</p> }
      <button mat-flat-button type="submit" [disabled]="form.invalid || !pos() || busy()">Trimite raportul</button>
    </form>
  `,
  styles: `.form{display:flex;flex-direction:column}.pos{font-size:12px;color:#555}.error{color:#b5475b;font-size:13px}`,
})
export class ReportForm {
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);
  private gis = inject(GisService);
  private reports = inject(ReportService);
  private router = inject(Router);

  point = input<{ lat: number; lon: number } | null>(null);
  done = output<void>();

  protected pos = signal<{ lat: number; lon: number } | null>(null);
  protected error = signal('');
  protected busy = signal(false);

  form = this.fb.nonNullable.group({
    type: ['coada' as ReportType, Validators.required],
    crowdLevel: [3, [Validators.required, Validators.min(1), Validators.max(5)]],
    waitMinutes: [null as number | null, [Validators.min(0), Validators.max(180)]],
    snowType: [null as SnowType | null],
    comment: ['', Validators.maxLength(200)],
  });

  constructor() {
    // poziția din click pe hartă are prioritate față de GPS
    effect(() => { const p = this.point(); if (p) this.pos.set(p); });
    navigator.geolocation?.getCurrentPosition(
      (g) => { if (!this.point()) this.pos.set({ lat: g.coords.latitude, lon: g.coords.longitude }); },
      () => this.error.set('Poziția GPS nu e disponibilă – dați click pe hartă.'),
    );
  }

  async submit() {
    const user = this.auth.user();
    if (!user) { this.router.navigate(['/login'], { queryParams: { next: '/harta' } }); return; }
    const p = this.pos()!;
    if (user.lastReportAt && Date.now() - user.lastReportAt < environment.reports.rateLimitMinutes * 60_000) {
      this.error.set('Poți trimite un raport nou peste câteva minute.');
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      const resortId = await this.gis.validateInSkiArea(p.lon, p.lat);
      if (!resortId) { this.error.set('Ești în afara unui domeniu schiabil.'); return; }
      const targetId = await this.gis.nearestTarget(p.lon, p.lat);
      const v = this.form.getRawValue();
      await this.reports.createReport({
        uid: user.uid, resortId, targetId, type: v.type, crowdLevel: v.crowdLevel,
        waitMinutes: v.type === 'coada' ? v.waitMinutes : null,
        snowType: v.type === 'zapada' ? v.snowType : null,
        lat: p.lat, lon: p.lon, comment: v.comment,
      });
      this.done.emit();
    } catch (e: any) {
      this.error.set(e?.code === 'PERMISSION_DENIED' ? 'Raport respins (limită sau date invalide).' : 'Eroare la trimitere. Încearcă din nou.');
    } finally {
      this.busy.set(false);
    }
  }
}
