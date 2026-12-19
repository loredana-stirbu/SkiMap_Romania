import { AfterViewInit, Component, DestroyRef, ElementRef, OnDestroy, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { combineLatest, switchMap } from 'rxjs';
import ArcGISMap from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import Graphic from '@arcgis/core/Graphic';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Polyline from '@arcgis/core/geometry/Polyline';
import Point from '@arcgis/core/geometry/Point';
import Locate from '@arcgis/core/widgets/Locate';
import Search from '@arcgis/core/widgets/Search';
import Legend from '@arcgis/core/widgets/Legend';
import Expand from '@arcgis/core/widgets/Expand';
import * as reactiveUtils from '@arcgis/core/core/reactiveUtils';
import { GisService } from '../../services/gis.service';
import { ReportService, VoteValue } from '../../services/report.service';
import { ResortService } from '../../services/resort.service';
import { AuthService } from '../../services/auth.service';
import { DIFFICULTY_COLORS, Report, Resort } from '../../models';
import { ReportForm } from '../../components/report-form/report-form';
import { ResortCard } from '../../components/resort-card/resort-card';
import { ResortInsight, ResortInsightsService } from '../../services/resort-insights.service';
import { RoutingService } from '../../services/routing.service';
import { reportPopup } from '../../services/map-popups';

const DIFFS = [
  { value: 'novice', label: 'Foarte ușoare' },
  { value: 'easy', label: 'Ușoare' },
  { value: 'intermediate', label: 'Medii' },
  { value: 'advanced', label: 'Dificile' },
  { value: 'expert', label: 'Foarte dificile' },
  { value: 'freeride', label: 'Freeride' },
];

const TYPE_LABELS: Record<string, string> = { coada: 'Coadă', aglomeratie: 'Aglomerație', zapada: 'Zăpadă', pericol: 'Pericol' };
const SNOW_LABELS: Record<string, string> = { pudra: 'pudră', batuta: 'bătută', gheata: 'gheață', umeda: 'umedă' };
const TYPE_COLORS: Record<string, string> = { coada: '#E65100', aglomeratie: '#C62828', zapada: '#0277BD', pericol: '#6A1B9A' };

/** Sub această scară (zoom pe stațiune) rapoartele apar ca puncte, peste heatmap. */
const POINTS_MIN_SCALE = 60000;

@Component({
  selector: 'app-harta',
  imports: [RouterLink, DecimalPipe, MatButtonModule, MatSlideToggleModule, ReportForm, ResortCard],
  templateUrl: './harta.html',
  styleUrl: './harta.scss',
})
export class HartaPage implements AfterViewInit, OnDestroy {
  private gis = inject(GisService);
  private reports = inject(ReportService);
  private resortsSvc = inject(ResortService);
  protected auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);
  private mapEl = viewChild.required<ElementRef<HTMLDivElement>>('map');

  protected diffs = DIFFS;
  protected diffColors = DIFFICULTY_COLORS;
  protected selected = signal(new Set(DIFFS.map((d) => d.value)));
  protected onlyOpen = signal(false);
  protected heatHours = signal<1 | 3>(3);
  protected active = signal<Report[]>([]);
  protected recent = computed(() => [...this.active()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 10));
  protected myVotes = signal<Record<string, VoteValue>>({});
  protected voteError = signal('');
  protected showForm = signal(false);
  protected clickedPoint = signal<{ lat: number; lon: number } | null>(null);
  private resortNames = signal<Record<string, string>>({});

  private view!: MapView;
  protected insights = inject(ResortInsightsService).insights;
  private routing = inject(RoutingService);
  private router = inject(Router);

  /** ?route=<resortId>&from=<lat,lon> – venit din „Du-mă acolo”. */
  route = input<string>();
  from = input<string>();
  /** ?focus=<resortId> – zoom pe stațiune (din asistent). */
  focus = input<string>();

  /** Traseul afișat: spre ce stațiune, cât durează, câți km. */
  protected trip = signal<{ name: string; minutes: number; km: number | null; estimated: boolean } | null>(null);
  protected tripState = signal<'idle' | 'locating' | 'routing' | 'error'>('idle');
  protected tripError = signal('');
  private routeLayer = new GraphicsLayer({ title: 'Traseu', listMode: 'hide' } as any);
  private viewReady = signal(false);

  constructor() {
    effect(() => {
      const id = this.route();
      const ready = this.viewReady();
      const resort = this.insights().find((i) => i.resort.id === id)?.resort;
      if (!id || !ready || !resort) return;
      untracked(() => this.startRoute(resort.id, this.from()));
    });
    effect(() => {
      const id = this.focus();
      const ready = this.viewReady();
      const i = this.insights().find((x) => x.resort.id === id);
      if (!id || !ready || !i || this.lastFocused === id) return;
      this.lastFocused = id;
      untracked(() => { this.flyTo(i); this.gis.glowArea(i.resort.osmSkiAreaId ?? null); });
    });

    // voturile mele pentru rapoartele afișate (ca să nu pot vota de două ori)
    combineLatest([toObservable(this.auth.user), toObservable(this.recent)])
      .pipe(
        switchMap(([u, list]) => this.reports.myVotes$(u?.uid, list.map((r) => r.id!))),
        takeUntilDestroyed(),
      )
      .subscribe((v) => this.myVotes.set(v));
  }

  /** Rapoartele ca heatmap (FeatureLayer client-side, ponderat cu crowdLevel). */
  private heatLayer = this.reportsLayer('Aglomerație (rapoarte)', {
    type: 'heatmap',
    field: 'crowdLevel',
    colorStops: [
      { ratio: 0, color: 'rgba(255, 255, 255, 0)' },
      { ratio: 0.2, color: 'rgba(255, 213, 79, 0.6)' },
      { ratio: 0.6, color: 'rgba(251, 140, 0, 0.8)' },
      { ratio: 1, color: 'rgba(229, 57, 53, 0.9)' },
    ],
    radius: 18,
    maxDensity: 0.04,
    minDensity: 0,
  });

  /** Aceleași rapoarte ca puncte colorate după tip, vizibile doar la zoom pe stațiune. */
  private pointsLayer = this.reportsLayer(
    'Rapoarte',
    {
      type: 'unique-value',
      field: 'type',
      uniqueValueInfos: Object.entries(TYPE_COLORS).map(([value, color]) => ({
        value,
        label: TYPE_LABELS[value],
        symbol: { type: 'simple-marker', color, size: 9, outline: { color: 'white', width: 1.2 } },
      })),
    },
    POINTS_MIN_SCALE,
  );

  private reportsLayer(title: string, renderer: any, minScale = 0) {
    return new FeatureLayer({
      title,
      source: [],
      objectIdField: 'oid',
      geometryType: 'point',
      spatialReference: { wkid: 4326 },
      minScale,
      fields: [
        { name: 'oid', type: 'oid' },
        { name: 'reportId', type: 'string' },
        { name: 'type', type: 'string' },
        { name: 'label', type: 'string' },
        { name: 'crowdLevel', type: 'integer' },
        { name: 'createdAt', type: 'double' },
      ],
      outFields: ['*'],
      popupTemplate: minScale
        ? {
            title: '{label}',
            content: (e: any) => {
              const r = this.active().find((x) => x.id === e.graphic.attributes.reportId);
              return r ? reportPopup(r, this.resortName(r.resortId)) : 'Raportul a expirat.';
            },
          }
        : undefined,
      renderer,
    } as any);
  }

  ngAfterViewInit() {
    const map = new ArcGISMap({
      basemap: 'arcgis/topographic',
      layers: [this.gis.skiAreasLayer, this.gis.glowLayer, this.routeLayer, this.gis.runsLayer, this.gis.liftsLayer, this.heatLayer, this.pointsLayer],
    });
    this.view = new MapView({ container: this.mapEl().nativeElement, map, center: [25.4, 45.45], zoom: 8 });
    // banda de stațiuni acoperă partea de jos a hărții: centrăm zoom-urile deasupra ei
    this.view.padding = { bottom: window.innerWidth > 860 ? 260 : 200 } as any;
    this.view.when(() => this.viewReady.set(true));
    // popup-ul domeniului: datele live ale stațiunii și butonul „Du-mă acolo”
    this.gis.insightLookup = (osmId) => this.insights().find((i) => i.resort.osmSkiAreaId === osmId);
    // popup-ul hărții se creează leneș în ArcGIS 4.34, deci ascultăm prin reactiveUtils
    // (view.popup.on direct aruncă eroare și oprea restul inițializării, inclusiv rapoartele)
    reactiveUtils.on(() => this.view.popup, 'trigger-action', (ev: any) => {
      if (ev.action.id !== 'traseu') return;
      const osmId = this.view.popup?.selectedFeature?.attributes?.id;
      const i = this.insights().find((x) => x.resort.osmSkiAreaId === osmId);
      if (i) { this.view.closePopup(); this.navigateTo(i); }
    });
    this.view.ui.add(new Search({ view: this.view }), 'top-right');
    this.view.ui.add(new Locate({ view: this.view }), 'top-left');
    const legend = new Legend({ view: this.view, layerInfos: [{ layer: this.gis.runsLayer }, { layer: this.pointsLayer }] as any });
    this.view.ui.add(new Expand({ view: this.view, content: legend, expandTooltip: 'Legendă', expandIcon: 'legend' } as any), 'top-left');

    // click pe hartă = punct pentru un raport nou (dacă formularul e deschis)
    this.view.on('click', (e) => {
      if (this.showForm() && e.mapPoint) {
        e.stopPropagation(); // nu deschidem popup-ul când alegem poziția raportului
        this.view.closePopup();
        this.clickedPoint.set({ lat: e.mapPoint.latitude!, lon: e.mapPoint.longitude! });
        // marcăm pe hartă punctul ales pentru raport
        this.view.graphics.removeAll();
        this.view.graphics.add(new Graphic({
          geometry: e.mapPoint,
          symbol: { type: 'simple-marker', style: 'x', color: '#1F4E79', size: 14, outline: { color: '#1F4E79', width: 3 } } as any,
        }));
      }
    });

    // starea live a stațiunilor și pârtiilor (Firebase) → popup, pârtii închise estompate, filtrul „doar deschise”
    combineLatest([this.resortsSvc.resorts$, this.resortsSvc.allSlopeStatus$()])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([resorts, status]) => {
        this.gis.setLiveData(resorts, status);
        this.gis.preloadResortRuns(resorts);
        this.resortNames.set(Object.fromEntries(resorts.map((r: Resort) => [r.id, r.name])));
        this.applyRunFilter();
      });

    // rapoartele active, în timp real
    this.reports
      .activeReports$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.active.set(list);
        this.refreshReportLayers();
      });

  }

  ngOnDestroy() {
    // Layer-ele GIS sunt partajate (GisService e singleton și le folosește și panoul operatorului).
    // MapView.destroy() distruge și layer-ele din hartă, așa că le scoatem înainte.
    this.view?.map?.removeMany([this.gis.skiAreasLayer, this.gis.glowLayer, this.gis.runsLayer, this.gis.liftsLayer]);
    this.gis.glowArea(null);
    this.view?.destroy();
  }

  toggleDiff(value: string, on: boolean) {
    const s = new Set(this.selected());
    on ? s.add(value) : s.delete(value);
    this.selected.set(s);
    this.applyRunFilter();
  }

  setOnlyOpen(on: boolean) {
    this.onlyOpen.set(on);
    this.applyRunFilter();
  }

  private async applyRunFilter() {
    if (!this.view) return;
    const lv = await this.view.whenLayerView(this.gis.runsLayer);
    lv.filter = { where: this.gis.runsWhere([...this.selected()], this.onlyOpen()) } as any;
  }

  toggleForm() {
    this.showForm.set(!this.showForm());
    if (!this.showForm()) { this.view?.graphics.removeAll(); this.clickedPoint.set(null); }
  }

  setHeatHours(h: 1 | 3) {
    this.heatHours.set(h);
    this.refreshReportLayers();
  }

  private async refreshReportLayers() {
    const since = Date.now() - this.heatHours() * 3600_000;
    const list = this.active().filter((r) => r.createdAt >= since);
    for (const layer of [this.heatLayer, this.pointsLayer]) {
      const old = await layer.queryFeatures();
      const adds = list.map((r) => new Graphic({
        geometry: new Point({ longitude: r.lon, latitude: r.lat }),
        attributes: { reportId: r.id, type: r.type, label: this.label(r), crowdLevel: r.crowdLevel, createdAt: r.createdAt },
      }));
      await layer.applyEdits({ deleteFeatures: old.features, addFeatures: adds });
    }
  }

  /** Hover pe cardul unei stațiuni: domeniul ei se luminează pe hartă. */
  glow(i: ResortInsight, on: boolean) {
    this.gis.glowArea(on ? i.resort.osmSkiAreaId ?? null : null);
  }

  async flyTo(i: ResortInsight) {
    if (!this.view) return;
    const ext = i.resort.osmSkiAreaId ? await this.gis.areaExtent(i.resort.osmSkiAreaId) : null;
    this.view.goTo(ext ? ext.expand(1.6) : { center: [i.resort.baseLon, i.resort.baseLat], zoom: 13 }, { duration: 900 });
  }

  private lastRouted = '';
  private lastFocused = '';

  /** Desenează traseul de la utilizator (parametrul from sau GPS) până la baza stațiunii. */
  async startRoute(resortId: string, from?: string) {
    const key = resortId + '|' + (from ?? '');
    if (this.lastRouted === key) return;
    this.lastRouted = key;
    const resort = this.insights().find((i) => i.resort.id === resortId)?.resort;
    if (!resort) return;

    this.tripError.set('');
    this.trip.set(null);
    let origin: { lat: number; lon: number } | null = null;
    const m = from?.match(/^(-?\d+(\.\d+)?),(-?\d+(\.\d+)?)$/);
    if (m) origin = { lat: +m[1], lon: +m[3] };
    if (!origin) {
      this.tripState.set('locating');
      origin = await new Promise((res) =>
        navigator.geolocation.getCurrentPosition(
          (g) => res({ lat: g.coords.latitude, lon: g.coords.longitude }),
          () => res(null),
          { timeout: 15000 },
        ),
      );
      if (!origin) {
        this.tripState.set('error');
        this.tripError.set('Nu avem acces la locația ta. Permite accesul la locație din browser și apasă din nou „Du-mă acolo”.');
        this.lastRouted = '';
        return;
      }
    }

    this.tripState.set('routing');
    const to = { lat: resort.baseLat, lon: resort.baseLon };
    const r = await this.routing.route(origin, to);
    const path = r.geometry ?? new Polyline({ paths: [[[origin.lon, origin.lat], [to.lon, to.lat]]], spatialReference: { wkid: 4326 } });
    const dash = r.geometry ? 'solid' : 'dash';
    this.routeLayer.removeAll();
    this.routeLayer.addMany([
      new Graphic({ geometry: path, symbol: { type: 'simple-line', color: [99, 210, 255, 0.28], width: 14, cap: 'round', join: 'round' } as any }),
      new Graphic({ geometry: path, symbol: { type: 'simple-line', color: [99, 210, 255, 0.6], width: 7, cap: 'round', join: 'round' } as any }),
      new Graphic({ geometry: path, symbol: { type: 'simple-line', color: [16, 42, 63, 1], width: 3, style: dash, cap: 'round', join: 'round' } as any }),
      new Graphic({
        geometry: new Point({ longitude: origin.lon, latitude: origin.lat }),
        symbol: { type: 'simple-marker', color: '#102A3F', size: 13, outline: { color: '#63D2FF', width: 3 } } as any,
      }),
      new Graphic({
        geometry: new Point({ longitude: to.lon, latitude: to.lat }),
        symbol: { type: 'simple-marker', style: 'diamond', color: '#FF6B3D', size: 18, outline: { color: '#fff', width: 2.5 } } as any,
      }),
    ]);
    this.trip.set({ name: resort.name, minutes: r.minutes, km: r.km, estimated: r.estimated });
    this.tripState.set('idle');
    // extinderea traseului, cu margine pentru caseta de sus (banda de jos e deja în view.padding)
    const ext = path.extent!.clone();
    const h = Math.max(ext.height, 0.02);
    ext.ymax += h * 0.45; // caseta traseului acoperă partea de sus a hărții
    ext.ymin -= h * 0.1;
    await this.view.goTo(ext.expand(1.3), { duration: 1000 }).catch(() => {});
  }

  /** „Du-mă acolo” din banda de stațiuni de pe hartă. */
  navigateTo(i: ResortInsight) {
    this.lastRouted = '';
    this.router.navigate([], { queryParams: { route: i.resort.id, from: null }, queryParamsHandling: 'merge' });
    this.startRoute(i.resort.id);
  }

  clearRoute() {
    this.routeLayer.removeAll();
    this.trip.set(null);
    this.tripState.set('idle');
    this.tripError.set('');
    this.lastRouted = '';
    this.router.navigate([], { queryParams: { route: null, from: null }, queryParamsHandling: 'merge' });
  }

  tripTime(min: number) {
    const h = Math.floor(min / 60);
    return h ? `${h} h ${min % 60} min` : `${min} min`;
  }

  goTo(r: Report) {
    this.view?.goTo({ center: [r.lon, r.lat], zoom: 15 }, { duration: 800 });
  }

  async vote(r: Report, value: VoteValue, ev: Event) {
    ev.stopPropagation();
    const u = this.auth.user();
    if (!u) return;
    this.voteError.set('');
    try {
      await this.reports.vote(r.id!, u.uid, value);
    } catch {
      this.voteError.set('Votul nu a fost înregistrat (ai votat deja sau raportul a expirat).');
    }
  }

  resortName(id: string) {
    return this.resortNames()[id] ?? this.insights().find((i) => i.resort.id === id)?.resort.name ?? 'Alt domeniu';
  }

  label(r: Report) {
    const t = TYPE_LABELS[r.type];
    const extra =
      r.type === 'coada' && r.waitMinutes != null ? ` ${r.waitMinutes} min`
      : r.type === 'aglomeratie' ? ` ${r.crowdLevel}/5`
      : r.snowType ? ` · ${SNOW_LABELS[r.snowType] ?? r.snowType}` : '';
    return `${t}${extra}`;
  }

  ago(r: Report) {
    const min = Math.max(0, Math.round((Date.now() - r.createdAt) / 60000));
    return min < 60 ? `acum ${min} min` : `acum ${Math.floor(min / 60)} h ${min % 60} min`;
  }

  typeColor(r: Report) {
    return TYPE_COLORS[r.type];
  }
}
