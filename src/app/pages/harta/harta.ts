import { AfterViewInit, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import ArcGISMap from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import Graphic from '@arcgis/core/Graphic';
import Point from '@arcgis/core/geometry/Point';
import Locate from '@arcgis/core/widgets/Locate';
import Search from '@arcgis/core/widgets/Search';
import Legend from '@arcgis/core/widgets/Legend';
import { GisService } from '../../services/gis.service';
import { ReportService } from '../../services/report.service';
import { Report } from '../../models';
import { ReportForm } from '../../components/report-form/report-form';

const DIFFS = [
  { value: 'novice', label: 'Foarte ușoare' },
  { value: 'easy', label: 'Ușoare' },
  { value: 'intermediate', label: 'Medii' },
  { value: 'advanced', label: 'Dificile' },
];

@Component({
  selector: 'app-harta',
  imports: [MatButtonModule, MatCheckboxModule, MatSlideToggleModule, MatButtonToggleModule, ReportForm],
  templateUrl: './harta.html',
  styleUrl: './harta.scss',
})
export class HartaPage implements AfterViewInit {
  private gis = inject(GisService);
  private reports = inject(ReportService);
  private destroyRef = inject(DestroyRef);
  private mapEl = viewChild.required<ElementRef<HTMLDivElement>>('map');

  protected diffs = DIFFS;
  protected selected = signal(new Set(DIFFS.map((d) => d.value)));
  protected heatHours = signal<1 | 3>(1);
  protected recent = signal<Report[]>([]);
  protected showForm = signal(false);
  protected clickedPoint = signal<{ lat: number; lon: number } | null>(null);

  private view!: MapView;
  private allReports: Report[] = [];

  /** Stratul cu rapoarte: FeatureLayer client-side cu HeatmapRenderer ponderat cu crowdLevel. */
  private reportsLayer = new FeatureLayer({
    title: 'Aglomerație (rapoarte)',
    source: [],
    objectIdField: 'oid',
    geometryType: 'point',
    spatialReference: { wkid: 4326 },
    fields: [
      { name: 'oid', type: 'oid' },
      { name: 'reportId', type: 'string' },
      { name: 'crowdLevel', type: 'integer' },
      { name: 'createdAt', type: 'double' },
    ],
    renderer: {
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
    } as any,
  });

  ngAfterViewInit() {
    const map = new ArcGISMap({
      basemap: 'arcgis/topographic',
      layers: [this.gis.skiAreasLayer, this.gis.runsLayer, this.gis.liftsLayer, this.reportsLayer],
    });
    this.view = new MapView({ container: this.mapEl().nativeElement, map, center: [25.4, 45.45], zoom: 8 });
    this.view.ui.add(new Search({ view: this.view }), 'top-right');
    this.view.ui.add(new Locate({ view: this.view }), 'top-left');
    this.view.ui.add(new Legend({ view: this.view }), 'bottom-left');

    // click pe hartă = punct pentru un raport nou (dacă formularul e deschis)
    this.view.on('click', (e) => {
      if (this.showForm() && e.mapPoint) this.clickedPoint.set({ lat: e.mapPoint.latitude!, lon: e.mapPoint.longitude! });
    });

    // rapoartele active, în timp real
    this.reports
      .activeReports$()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => {
        this.allReports = list;
        this.recent.set([...list].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8));
        this.refreshHeatmap();
      });
  }

  toggleDiff(value: string, on: boolean) {
    const s = new Set(this.selected());
    on ? s.add(value) : s.delete(value);
    this.selected.set(s);
    this.applyRunFilter();
  }

  async applyRunFilter(onlyOpen = false) {
    const lv = await this.view.whenLayerView(this.gis.runsLayer);
    const values = [...this.selected()].map((v) => `'${v}'`).join(',') || "''";
    lv.filter = { where: `difficulty IN (${values})` } as any;
    // TODO (T11): „doar deschise” – filtrare pe lista de pârtii deschise din /slopeStatus
  }

  setHeatHours(h: 1 | 3) {
    this.heatHours.set(h);
    this.refreshHeatmap();
  }

  private async refreshHeatmap() {
    const since = Date.now() - this.heatHours() * 3600_000;
    const old = await this.reportsLayer.queryFeatures();
    const adds = this.allReports
      .filter((r) => r.createdAt >= since)
      .map((r) => new Graphic({
        geometry: new Point({ longitude: r.lon, latitude: r.lat }),
        attributes: { reportId: r.id, crowdLevel: r.crowdLevel, createdAt: r.createdAt },
      }));
    await this.reportsLayer.applyEdits({ deleteFeatures: old.features, addFeatures: adds });
  }

  label(r: Report) {
    const t = { coada: 'Coadă', aglomeratie: 'Aglomerație', zapada: 'Zăpadă', pericol: 'Pericol' }[r.type];
    const extra = r.type === 'coada' && r.waitMinutes != null ? ` ${r.waitMinutes} min` : r.type === 'aglomeratie' ? ` ${r.crowdLevel}/5` : r.snowType ? ` · ${r.snowType}` : '';
    const ago = Math.round((Date.now() - r.createdAt) / 60000);
    return `${t}${extra} · acum ${ago} min`;
  }
}
