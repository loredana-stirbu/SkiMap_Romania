import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ReportService } from '../../services/report.service';
import { ResortService } from '../../services/resort.service';

/**
 * Dashboard administrator (T19) – schelet M1.
 * De implementat în M2/M3: grafice Chart.js (ng2-charts), gestionarea rolurilor, moderare rapoarte.
 */
@Component({
  selector: 'app-admin',
  template: `
    <div class="wrap">
      <h2>Administrare</h2>
      <table>
        <tr><th>Stațiune</th><th>Rapoarte active</th></tr>
        @for (row of perResort(); track row.name) {
          <tr><td>{{ row.name }}</td><td>{{ row.count }}</td></tr>
        }
      </table>
    </div>
  `,
  styles: `.wrap{max-width:900px;margin:24px auto;padding:0 16px}table{border-collapse:collapse}td,th{border:1px solid #dde3ea;padding:6px 12px;text-align:left}`,
})
export class AdminPage {
  private reports = toSignal(inject(ReportService).activeReports$(), { initialValue: [] });
  private resorts = toSignal(inject(ResortService).resorts$, { initialValue: [] });
  protected perResort = computed(() =>
    this.resorts().map((r) => ({ name: r.name, count: this.reports().filter((x) => x.resortId === r.id).length })),
  );
}
