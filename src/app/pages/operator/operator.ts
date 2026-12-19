import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { of, switchMap } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ResortService } from '../../services/resort.service';
import { ReportService } from '../../services/report.service';
import { DIFFICULTY_LABELS, GisService, RunInfo } from '../../services/gis.service';
import { DIFFICULTY_COLORS, Report, SlopeStatus } from '../../models';
import { RESORT_MEDIA } from '../../data/resort-media';

const TYPE_LABELS: Record<string, string> = { coada: 'Coadă', aglomeratie: 'Aglomerație', zapada: 'Zăpadă', pericol: 'Pericol' };

/**
 * Panoul Operator (T13): operatorul își administrează stațiunea (deschisă, strat de zăpadă, program),
 * starea fiecărei pârtii (deschisă / bătută / nocturnă / notă) și șterge rapoartele false.
 * Adminul poate alege orice stațiune. Toate scrierile sunt verificate de Security Rules.
 */
@Component({
  selector: 'app-operator',
  imports: [DecimalPipe, FormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatSlideToggleModule],
  templateUrl: './operator.html',
  styleUrl: './operator.scss',
})
export class OperatorPage {
  private auth = inject(AuthService);
  private resorts = inject(ResortService);
  private reports = inject(ReportService);
  private gis = inject(GisService);
  private destroyRef = inject(DestroyRef);

  protected diffColors = DIFFICULTY_COLORS;
  protected diffLabels = DIFFICULTY_LABELS;
  protected typeLabels = TYPE_LABELS;

  protected user = this.auth.user;
  protected isAdmin = computed(() => this.user()?.role === 'admin');
  protected allResorts = toSignal(this.resorts.resorts$, { initialValue: [] });

  /** Stațiunea administrată: operatorOf pentru operator, selecție liberă pentru admin. */
  protected adminChoice = signal<string | null>(null);
  protected resortId = computed(() => (this.isAdmin() ? this.adminChoice() ?? this.allResorts()[0]?.id ?? null : this.user()?.operatorOf ?? null));
  protected resort = computed(() => this.allResorts().find((r) => r.id === this.resortId()) ?? null);
  protected media = computed(() => (this.resortId() ? RESORT_MEDIA[this.resortId()!] : undefined));

  protected runs = signal<RunInfo[]>([]);
  protected runsLoading = signal(false);
  protected status = signal<Record<string, SlopeStatus>>({});
  protected resortReports = signal<Report[]>([]);
  protected openCount = computed(() => this.runs().filter((r) => this.status()[r.id]?.open).length);

  /** Câmpurile editabile ale stațiunii (copiate din Firebase când se schimbă stațiunea). */
  protected form = { isOpen: true, snowDepthCm: null as number | null, schedule: '' };
  protected notes: Record<string, string> = {};
  protected saved = signal('');
  protected error = signal('');

  constructor() {
    const id$ = toObservable(this.resortId);
    id$.pipe(switchMap((id) => (id ? this.resorts.slopeStatus$(id) : of({} as Record<string, SlopeStatus>))), takeUntilDestroyed())
      .subscribe((s) => {
        this.status.set(s);
        for (const [runId, st] of Object.entries(s)) if (!(runId in this.notes)) this.notes[runId] = st.note ?? '';
      });
    id$.pipe(switchMap((id) => (id ? this.reports.activeReports$(id) : of([] as Report[]))), takeUntilDestroyed())
      .subscribe((list) => this.resortReports.set([...list].sort((a, b) => b.createdAt - a.createdAt)));

    // la schimbarea stațiunii: pârtiile din GeoJSON (după osmSkiAreaId) și formularul stațiunii
    let lastId: string | null = null;
    effect(() => {
      const r = this.resort();
      if (!r || r.id === lastId) return;
      lastId = r.id;
      this.form = { isOpen: r.isOpen, snowDepthCm: r.snowDepthCm ?? null, schedule: r.schedule ?? '' };
      this.notes = {};
      this.loadRuns(r.osmSkiAreaId);
    });
  }

  private async loadRuns(skiAreaId?: string) {
    this.runs.set([]);
    if (!skiAreaId) return;
    this.runsLoading.set(true);
    try {
      this.runs.set(await this.gis.runsOfArea(skiAreaId));
    } finally {
      this.runsLoading.set(false);
    }
  }

  private async guard(op: () => Promise<unknown>, okMsg = 'Salvat.') {
    this.error.set('');
    try {
      await op();
      this.saved.set(okMsg);
      setTimeout(() => this.saved.set(''), 2500);
    } catch (e: any) {
      this.error.set(String(e?.code ?? e).toLowerCase().includes('permission')
        ? 'Nu ai drept de scriere pentru această stațiune.'
        : 'Salvarea a eșuat. Încearcă din nou.');
    }
  }

  saveResort() {
    const r = this.resort(), u = this.user();
    if (!r || !u) return;
    const snow = this.form.snowDepthCm;
    return this.guard(() => this.resorts.updateResort(r.id, {
      isOpen: this.form.isOpen,
      snowDepthCm: snow == null || isNaN(snow) ? null as any : Math.max(0, Math.round(snow)),
      schedule: this.form.schedule.trim(),
    }, u.uid), 'Datele stațiunii au fost salvate.');
  }

  setSlope(run: RunInfo, patch: Partial<SlopeStatus>) {
    const r = this.resort(), u = this.user();
    if (!r || !u) return;
    const current = this.status()[run.id];
    const full = { open: current?.open ?? false, groomed: current?.groomed ?? false, ...patch };
    return this.guard(() => this.resorts.updateSlope(r.id, run.id, full, u.uid), `${run.name || 'Pârtia'}: salvat.`);
  }

  saveNote(run: RunInfo) {
    const note = (this.notes[run.id] ?? '').trim().slice(0, 120);
    if (note === (this.status()[run.id]?.note ?? '')) return;
    return this.setSlope(run, { note });
  }

  setAll(open: boolean) {
    const r = this.resort(), u = this.user();
    if (!r || !u) return;
    return this.guard(
      () => this.resorts.updateAllSlopes(r.id, this.runs().map((x) => x.id), { open }, u.uid),
      open ? 'Toate pârtiile sunt deschise.' : 'Toate pârtiile sunt închise.',
    );
  }

  deleteReport(rep: Report) {
    return this.guard(() => this.reports.deleteReport(rep.id!), 'Raport șters.');
  }

  reportLabel(r: Report) {
    const extra = r.type === 'coada' && r.waitMinutes != null ? ` ${r.waitMinutes} min` : r.type === 'aglomeratie' ? ` ${r.crowdLevel}/5` : r.snowType ? ` · ${r.snowType}` : '';
    const min = Math.round((Date.now() - r.createdAt) / 60000);
    return `${TYPE_LABELS[r.type]}${extra} · acum ${min} min`;
  }
}
