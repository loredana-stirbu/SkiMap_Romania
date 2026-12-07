import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { AuthService } from '../../services/auth.service';
import { ResortService } from '../../services/resort.service';

/**
 * Panoul Operator (T13) – schelet M1.
 * De implementat în M2: lista pârtiilor stațiunii (din runs_ro) cu toggle deschisă / bătută,
 * strat de zăpadă și program (ResortService.updateSlope / updateResort), ștergere rapoarte false.
 */
@Component({
  selector: 'app-operator',
  imports: [MatButtonModule],
  template: `
    <div class="wrap">
      <h2>Panou operator</h2>
      @if (resort(); as r) {
        <p><b>{{ r.name }}</b> · {{ r.isOpen ? 'deschisă' : 'închisă' }} · {{ r.snowDepthCm ?? '?' }} cm zăpadă</p>
      } @else {
        <p>Contul nu este asociat cu o stațiune (câmpul operatorOf). Asocierea o face un administrator.</p>
      }
    </div>
  `,
  styles: `.wrap{max-width:900px;margin:24px auto;padding:0 16px}`,
})
export class OperatorPage {
  private auth = inject(AuthService);
  private resorts = inject(ResortService);
  private all = toSignal(this.resorts.resorts$, { initialValue: [] });
  protected resort = computed(() => this.all().find((r) => r.id === this.auth.user()?.operatorOf) ?? null);
}
