import { Component, computed, input, output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { PISTE_GROUPS, ResortInsight, conditionsStars, crowdTone } from '../../services/resort-insights.service';

/**
 * Cardul unei stațiuni: fotografie, starea live și compoziția pârtiilor.
 * Haloul cardului are culoarea aglomerației raportate (gheață = liniște, portocaliu = aglomerat).
 */
@Component({
  selector: 'app-resort-card',
  imports: [DecimalPipe],
  template: `
    @let i = insight();
    <article
      class="card"
      [class.compact]="compact()"
      [class.closed]="!i.resort.isOpen"
      [style.--tone]="tone().rgb"
      tabindex="0"
      (mouseenter)="hover.emit(true)"
      (mouseleave)="hover.emit(false)"
      (focus)="hover.emit(true)"
      (blur)="hover.emit(false)"
      (click)="pick.emit()"
      (keydown.enter)="pick.emit()"
      [attr.aria-label]="i.resort.name + ', ' + tone().label"
    >
      <div class="photo">
        @if (i.media) {
          <img [src]="i.media.photo" [alt]="'Pârtie la ' + i.resort.name" loading="lazy" />
        }
        <span class="state" [class.off]="!i.resort.isOpen">{{ i.resort.isOpen ? 'Deschisă' : 'Închisă' }}</span>
        <div class="title">
          <h3>{{ i.resort.name }}</h3>
          @if (i.media) { <span class="county">jud. {{ i.media.county }}</span> }
        </div>
      </div>

      <div class="body">
        @if (rating() != null) {
          <p class="rating" title="Calculat din pârtiile deschise, aglomerație, zăpadă și cozi">
            <span class="sm-stars">
              @for (n of [1, 2, 3, 4, 5]; track n) { <i [class.full]="rating()! >= n" [class.half]="rating()! >= n - 0.5 && rating()! < n"></i> }
            </span>
            <b>{{ rating()!.toString().replace('.', ',') }}</b><span>condiții azi</span>
          </p>
        }
        <div class="bar" role="img" [attr.aria-label]="barLabel()">
          @for (g of groups(); track g.key) {
            <span [style.flex-grow]="g.km" [style.background]="g.color" [title]="g.label + ': ' + (g.km | number: '1.1-1') + ' km'"></span>
          }
        </div>

        <dl class="facts">
          <div>
            <dt>{{ compact() ? 'Deschise' : 'Pârtii deschise' }}</dt>
            <dd class="num">{{ i.openRuns }}<small>/{{ i.stats?.runs ?? '–' }}</small></dd>
          </div>
          <div>
            <dt>Zăpadă</dt>
            <dd class="num">{{ i.resort.snowDepthCm ?? '–' }}<small> cm</small></dd>
          </div>
          @if (!compact()) {
            <div>
              <dt>Km deschiși</dt>
              <dd class="num">{{ i.openKm | number: '1.0-1' }}<small>/{{ (i.stats?.totalKm ?? 0) | number: '1.0-0' }}</small></dd>
            </div>
            <div>
              <dt>Instalații</dt>
              <dd class="num">{{ i.stats?.lifts ?? '–' }}</dd>
            </div>
          }
          <div>
            <dt>{{ compact() ? 'Coadă' : 'Coadă medie' }}</dt>
            <dd class="num">{{ i.wait == null ? '–' : (i.wait | number: '1.0-0') }}<small>{{ i.wait == null ? '' : ' min' }}</small></dd>
          </div>
        </dl>

        <p class="crowd">
          <span class="pulse" aria-hidden="true"></span>
          <span class="label">{{ tone().label }}</span>
          <span class="muted">{{ i.reports }} {{ compact() ? '' : (i.reports === 1 ? 'raport' : 'rapoarte') }} în 3 h</span>
        </p>
        @if (!compact() && i.resort.schedule) {
          <p class="schedule muted">Program {{ i.resort.schedule }}</p>
        }
        <button type="button" class="go" (click)="$event.stopPropagation(); navigate.emit()" (keydown.enter)="$event.stopPropagation()">
          Du-mă acolo
        </button>
      </div>
    </article>
  `,
  styleUrl: './resort-card.scss',
})
export class ResortCard {
  insight = input.required<ResortInsight>();
  compact = input(false);
  hover = output<boolean>();
  pick = output<void>();
  /** „Du-mă acolo”: traseul de la utilizator până la stațiune. */
  navigate = output<void>();

  protected tone = computed(() => crowdTone(this.insight().crowd));
  protected rating = computed(() => conditionsStars(this.insight()));

  protected groups = computed(() => {
    const km = this.insight().stats?.kmByGroup;
    return PISTE_GROUPS.map((g) => ({ ...g, km: km?.[g.key] ?? 0 })).filter((g) => g.km > 0.05);
  });

  protected barLabel = computed(() =>
    'Compoziția pârtiilor: ' + this.groups().map((g) => `${g.label} ${g.km.toFixed(1)} km`).join(', '),
  );
}
