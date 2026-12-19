import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { AuthService } from '../../services/auth.service';
import { ReportService } from '../../services/report.service';
import { ResortService } from '../../services/resort.service';
import { AppUser, Role } from '../../models';

/**
 * Administrare (T19, partea din M2): rolurile utilizatorilor și asocierea operatorilor cu stațiunile,
 * plus o situație a rapoartelor active pe stațiuni. Graficele (Chart.js) urmează în M3.
 */
@Component({
  selector: 'app-admin',
  imports: [DecimalPipe, MatButtonModule, MatSelectModule],
  template: `
    <div class="wrap">
      <h1>Administrare</h1>
      <p class="muted lead">Rolurile utilizatorilor și situația rapoartelor pe stațiuni.</p>
      @if (msg()) { <p class="ok">{{ msg() }}</p> }
      @if (error()) { <p class="error">{{ error() }}</p> }

      <section class="card">
        <h3>Utilizatori și roluri ({{ users().length }})</h3>
        <p class="muted">Un operator poate modifica doar stațiunea asociată. Rolurile sunt verificate și de Security Rules.</p>
        <table class="data-table">
          <thead><tr><th>Nume</th><th>Email</th><th>Nivel</th><th>Rol</th><th>Stațiune (operator)</th><th></th></tr></thead>
          <tbody>
            @for (u of users(); track u.uid) {
              <tr>
                <td>{{ u.displayName }}</td>
                <td>{{ u.email }}</td>
                <td>{{ u.skillLevel }}</td>
                <td>
                  <mat-select [value]="draft(u).role" (selectionChange)="edit(u, { role: $event.value })" [disabled]="u.uid === me()?.uid">
                    <mat-option value="schior">schior</mat-option>
                    <mat-option value="operator">operator</mat-option>
                    <mat-option value="admin">admin</mat-option>
                  </mat-select>
                </td>
                <td>
                  <mat-select [value]="draft(u).operatorOf" (selectionChange)="edit(u, { operatorOf: $event.value })" [disabled]="draft(u).role !== 'operator'" placeholder="–">
                    @for (r of resorts(); track r.id) { <mat-option [value]="r.id">{{ r.name }}</mat-option> }
                  </mat-select>
                </td>
                <td>
                  @if (changed(u)) { <button mat-flat-button (click)="save(u)">Salvează</button> }
                  @else if (u.uid === me()?.uid) { <span class="muted">(tu)</span> }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </section>

      <section class="card">
        <h3>Rapoarte active pe stațiuni</h3>
        <table class="data-table">
          <thead><tr><th>Stațiune</th><th>Stare</th><th>Rapoarte active</th><th>Aglomerație medie</th><th>Coadă medie</th></tr></thead>
          <tbody>
            @for (row of perResort(); track row.id) {
              <tr>
                <td>{{ row.name }}</td>
                <td>{{ row.isOpen ? 'deschisă' : 'închisă' }}</td>
                <td>{{ row.count }}</td>
                <td>{{ row.crowd == null ? '–' : (row.crowd | number: '1.1-1') + ' / 5' }}</td>
                <td>{{ row.wait == null ? '–' : (row.wait | number: '1.0-0') + ' min' }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    </div>
  `,
  styles: `.wrap{max-width:1050px;margin:32px auto 48px;padding:0 16px}h1{font-size:38px}.lead{margin:6px 0 8px}
    .card{background:var(--paper);border-radius:var(--radius-l);padding:18px 20px;margin:18px 0;box-shadow:0 0 0 1px var(--frost),0 10px 26px -18px rgba(16,42,63,.45)}
    .card h3{margin:0 0 8px;font-size:18px}
    mat-select{width:170px}.muted{color:#777;font-size:13px}.ok{color:#2e7d32}.error{color:#b5475b}`,
})
export class AdminPage {
  private auth = inject(AuthService);
  protected me = this.auth.user;
  protected users = toSignal(this.auth.allUsers$(), { initialValue: [] as AppUser[] });
  protected resorts = toSignal(inject(ResortService).resorts$, { initialValue: [] });
  private reports = toSignal(inject(ReportService).activeReports$(), { initialValue: [] });

  /** Modificările nesalvate, pe uid. */
  private drafts = signal<Record<string, { role: Role; operatorOf: string | null }>>({});
  protected msg = signal('');
  protected error = signal('');

  protected perResort = computed(() =>
    this.resorts().map((r) => {
      const rs = this.reports().filter((x) => x.resortId === r.id);
      const waits = rs.map((x) => x.waitMinutes).filter((w): w is number => typeof w === 'number');
      return {
        id: r.id,
        name: r.name,
        isOpen: r.isOpen,
        count: rs.length,
        crowd: rs.length ? rs.reduce((s, x) => s + x.crowdLevel, 0) / rs.length : null,
        wait: waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null,
      };
    }),
  );

  draft(u: AppUser) {
    return this.drafts()[u.uid] ?? { role: u.role, operatorOf: u.operatorOf ?? null };
  }

  edit(u: AppUser, patch: Partial<{ role: Role; operatorOf: string | null }>) {
    const next = { ...this.draft(u), ...patch };
    if (next.role !== 'operator') next.operatorOf = null;
    this.drafts.update((d) => ({ ...d, [u.uid]: next }));
  }

  changed(u: AppUser) {
    const d = this.drafts()[u.uid];
    return !!d && (d.role !== u.role || (d.operatorOf ?? null) !== (u.operatorOf ?? null));
  }

  async save(u: AppUser) {
    const d = this.draft(u);
    this.msg.set('');
    this.error.set('');
    if (d.role === 'operator' && !d.operatorOf) {
      this.error.set('Alege stațiunea pe care o administrează operatorul.');
      return;
    }
    try {
      await this.auth.setRole(u.uid, d.role, d.operatorOf);
      this.drafts.update(({ [u.uid]: _, ...rest }) => rest);
      this.msg.set(`${u.displayName}: rol ${d.role}${d.operatorOf ? ' · ' + d.operatorOf : ''}.`);
    } catch {
      this.error.set('Salvarea a eșuat (doar un administrator poate schimba roluri).');
    }
  }
}
