import { AfterViewInit, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { HERO_MEDIA } from '../../data/resort-media';
import { GisService } from '../../services/gis.service';
import { ReportService } from '../../services/report.service';
import { PISTE_GROUPS, ResortInsightsService } from '../../services/resort-insights.service';
import { ResortCard } from '../../components/resort-card/resort-card';
import { Report } from '../../models';

const TYPE_LABELS: Record<string, string> = { coada: 'Coadă', aglomeratie: 'Aglomerație', zapada: 'Zăpadă', pericol: 'Pericol' };
const TYPE_COLORS: Record<string, string> = { coada: '#E65100', aglomeratie: '#C62828', zapada: '#0277BD', pericol: '#6A1B9A' };

/** Pagina principală: ce face aplicația, cu datele live din stațiuni. */
@Component({
  selector: 'app-acasa',
  imports: [DecimalPipe, RouterLink, MatButtonModule, ResortCard],
  templateUrl: './acasa.html',
  styleUrl: './acasa.scss',
})
export class AcasaPage implements AfterViewInit, OnDestroy {
  private gis = inject(GisService);
  private router = inject(Router);
  protected insights = inject(ResortInsightsService).insights;
  private reports = toSignal(inject(ReportService).activeReports$(), { initialValue: [] as Report[] });

  protected hero = HERO_MEDIA;
  protected groups = PISTE_GROUPS;
  protected totals = signal<{ areas: number; runs: number; lifts: number } | null>(null);
  protected openFaq = signal<number | null>(0);

  /** Două stațiuni pentru vitrina din antet: cele mai multe pârtii deschise. */
  protected showcase = computed(() => [...this.insights()].sort((a, b) => b.openRuns - a.openRuns).slice(0, 2));
  protected featured = computed(() => this.showcase()[0]);
  protected activeCount = computed(() => this.reports().length);
  protected latest = computed(() => [...this.reports()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3));
  protected openRunsTotal = computed(() => this.insights().reduce((s, i) => s + i.openRuns, 0));

  protected faq = [
    {
      q: 'Ce stațiuni sunt în aplicație?',
      a: 'Pe hartă apar toate domeniile schiabile din România din OpenStreetMap, cu pârtii și instalații. Starea live a pârtiilor (deschisă, bătută, nocturnă) o avem pentru cele 13 stațiuni cu operator în aplicație, de la Poiana Brașov, Sinaia și Predeal până la Parâng, Păltiniș, Rânca și Borșa.',
    },
    {
      q: 'Cine trimite rapoartele de aglomerație?',
      a: 'Schiorii care sunt chiar atunci pe munte. Raportul se poate trimite doar dintr-un punct aflat într-un domeniu schiabil, iar fiecare cont poate trimite cel mult un raport la 5 minute.',
    },
    {
      q: 'Cât timp rămâne un raport pe hartă?',
      a: 'Trei ore. După aceea expiră automat. Dacă alți schiori votează că nu mai e valabil, raportul dispare mai repede.',
    },
    {
      q: 'Cum se calculează recomandarea „Unde schiez azi?”',
      a: 'Fiecare stațiune primește un scor din 100: contează cel mai mult kilometrii de pârtie deschisă pe nivelul tău, apoi aglomerația și cozile raportate, zăpada și timpul de drum de la tine până acolo.',
    },
    {
      q: 'Trebuie să îmi fac cont?',
      a: 'Harta și starea pârtiilor se văd fără cont. Contul îți trebuie ca să trimiți rapoarte, să votezi rapoartele altora și pentru recomandări.',
    },
  ];

  private snow = viewChild<ElementRef<HTMLCanvasElement>>('snow');
  private raf = 0;
  private stop = false;

  constructor() {
    this.gis.totals().then((t) => this.totals.set(t)).catch(() => {});
  }

  ngAfterViewInit() {
    this.startSnow();
  }

  ngOnDestroy() {
    this.stop = true;
    cancelAnimationFrame(this.raf);
  }

  openMap() {
    this.router.navigate(['/harta']);
  }

  routeTo(resortId: string) {
    this.router.navigate(['/harta'], { queryParams: { route: resortId } });
  }

  toggleFaq(i: number) {
    this.openFaq.set(this.openFaq() === i ? null : i);
  }

  label(r: Report) {
    const extra = r.type === 'coada' && r.waitMinutes != null ? ` ${r.waitMinutes} min` : r.type === 'aglomeratie' ? ` ${r.crowdLevel}/5` : '';
    return TYPE_LABELS[r.type] + extra;
  }

  color(r: Report) {
    return TYPE_COLORS[r.type];
  }

  ago(r: Report) {
    const min = Math.max(0, Math.round((Date.now() - r.createdAt) / 60000));
    return min < 60 ? `acum ${min} min` : `acum ${Math.floor(min / 60)} h`;
  }

  resortName(id: string) {
    return this.insights().find((i) => i.resort.id === id)?.resort.name ?? 'Alt domeniu';
  }

  /** Ninsoare discretă peste banda cu numele aplicației (oprită pentru „reduced motion”). */
  private startSnow() {
    const canvas = this.snow()?.nativeElement;
    if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d')!;
    const flakes = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2, s: 0.15 + Math.random() * 0.5, d: Math.random() * Math.PI * 2 }));
    const draw = () => {
      if (this.stop) return;
      const w = (canvas.width = canvas.clientWidth * devicePixelRatio);
      const h = (canvas.height = canvas.clientHeight * devicePixelRatio);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const f of flakes) {
        f.y += (f.s * devicePixelRatio) / h;
        f.d += 0.01;
        f.x += Math.sin(f.d) * 0.0004;
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, f.r * devicePixelRatio, 0, Math.PI * 2);
        ctx.fill();
      }
      this.raf = requestAnimationFrame(draw);
    };
    draw();
  }
}
