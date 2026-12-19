import { CategoryPhoto, liftPhoto, reportPhoto, runPhoto } from '../data/category-media';
import { Report, SlopeStatus } from '../models';
import { ResortInsight, conditionsStars, crowdTone } from './resort-insights.service';

/**
 * Conținutul popup-urilor de pe hartă: fotografie reprezentativă, titlu, detalii.
 * Întoarcem elemente DOM (nu șiruri HTML), iar tot textul venit din date e escapat.
 */

export const DIFFICULTY_LABELS: Record<string, string> = {
  novice: 'Foarte ușoară',
  easy: 'Ușoară',
  intermediate: 'Medie',
  advanced: 'Dificilă',
  expert: 'Foarte dificilă',
  freeride: 'Freeride',
};

const DIFFICULTY_TEXT: Record<string, string> = {
  novice: 'Pantă mică, pentru primii pași pe schiuri și pentru școala de schi.',
  easy: 'Pârtie albastră: pantă moderată, bună pentru începătorii care controlează virajele.',
  intermediate: 'Pârtie roșie: mai abruptă, pentru schiorii care coboară sigur în viraje paralele.',
  advanced: 'Pârtie neagră: pantă mare, uneori cu gheață sau denivelări. Doar pentru avansați.',
  expert: 'Pârtie neagră foarte abruptă. Doar pentru schiori experimentați.',
  freeride: 'Coborâre în afara pârtiei amenajate, pe zăpadă nepreparată. Doar cu echipament și experiență.',
};

const DIFFICULTY_COLORS: Record<string, string> = {
  novice: '#2E7D32', easy: '#1565C0', intermediate: '#C62828', advanced: '#212121', expert: '#212121', freeride: '#F9A825',
};

export const LIFT_LABELS: Record<string, string> = {
  cable_car: 'Telecabină',
  gondola: 'Telegondolă',
  mixed_lift: 'Instalație mixtă',
  chair_lift: 'Telescaun',
  drag_lift: 'Teleschi',
  't-bar': 'Teleschi (T-bar)',
  'j-bar': 'Teleschi (J-bar)',
  platter: 'Teleschi (taler)',
  rope_tow: 'Teleschi cu coardă',
  magic_carpet: 'Bandă rulantă',
};

const REPORT_LABELS: Record<string, string> = { coada: 'Coadă la instalație', aglomeratie: 'Aglomerație pe pârtie', zapada: 'Condiții de zăpadă', pericol: 'Pericol semnalat' };
const SNOW_LABELS: Record<string, string> = { pudra: 'pudră', batuta: 'bătută', gheata: 'gheață', umeda: 'umedă' };

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const ago = (t?: number | null) => {
  if (!t) return '';
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  return min < 60 ? `acum ${min} min` : min < 1440 ? `acum ${Math.round(min / 60)} h` : new Date(t).toLocaleDateString('ro-RO');
};

function el(html: string) {
  const div = document.createElement('div');
  div.className = 'sm-pop';
  div.innerHTML = html;
  return div;
}

function hero(p: CategoryPhoto | { url: string }, chip = '', chipColor = '') {
  return `<figure class="sm-hero"><img src="${esc(p.url)}" alt="" loading="lazy" />${
    chip ? `<span class="sm-chip" style="--c:${esc(chipColor || '#102A3F')}">${esc(chip)}</span>` : ''
  }</figure>`;
}

function facts(rows: [string, string][]) {
  return `<dl class="sm-facts">${rows.filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

export function stars(value: number | null) {
  if (value == null) return '';
  let html = '';
  for (let i = 1; i <= 5; i++) html += `<i class="${value >= i ? 'full' : value >= i - 0.5 ? 'half' : ''}"></i>`;
  return `<span class="sm-stars" aria-label="${value} din 5 stele">${html}</span>`;
}

export function runPopup(a: any, s: SlopeStatus | undefined) {
  const diff = a.difficulty ?? '';
  const state = s
    ? `<span class="sm-state ${s.open ? 'on' : 'off'}">${s.open ? 'Deschisă' : 'Închisă'}</span>${s.groomed ? '<span class="sm-tag">bătută</span>' : ''}${s.nightSkiing ? '<span class="sm-tag">nocturnă</span>' : ''}`
    : '<span class="sm-muted">Stare necunoscută (stațiunea nu are operator în aplicație)</span>';
  return el(`
    ${hero(runPhoto(diff), DIFFICULTY_LABELS[diff] ?? 'Dificultate necunoscută', DIFFICULTY_COLORS[diff])}
    <div class="sm-body">
      <p class="sm-line">${state}</p>
      <p class="sm-text">${esc(DIFFICULTY_TEXT[diff] ?? 'Dificultatea nu e marcată în OpenStreetMap.')}</p>
      ${facts([
        ['Lungime', a.lengthM ? `${Math.round(a.lengthM).toLocaleString('ro-RO')} m` : ''],
        ['Preparare', a.grooming ? esc(a.grooming) : ''],
        ['Actualizat', s?.updatedAt ? ago(s.updatedAt) : ''],
      ])}
      ${s?.note ? `<p class="sm-note">${esc(s.note)}</p>` : ''}
    </div>`);
}

export function liftPopup(a: any) {
  const type = a.liftType ?? '';
  return el(`
    ${hero(liftPhoto(type), LIFT_LABELS[type] ?? 'Instalație pe cablu')}
    <div class="sm-body">
      ${facts([
        ['Tip', esc(LIFT_LABELS[type] ?? type ?? '–')],
        ['Capacitate', a.capacity ? `${esc(a.capacity)} pers./oră` : ''],
      ])}
    </div>`);
}

export function areaPopup(a: any, i: ResortInsight | undefined, generic: { url: string }) {
  if (!i) {
    return el(`
      ${hero(generic, 'Domeniu schiabil')}
      <div class="sm-body">
        <p class="sm-text">Domeniu schiabil din OpenStreetMap. Starea pârtiilor nu e administrată în aplicație, dar poți vedea pârtiile și instalațiile pe hartă.</p>
      </div>`);
  }
  const r = i.resort;
  const tone = crowdTone(i.crowd);
  const st = conditionsStars(i);
  return el(`
    ${hero(i.media ? { url: i.media.photo } : generic, r.isOpen ? 'Deschisă' : 'Închisă', r.isOpen ? '#2FBF71' : '#D6455D')}
    <div class="sm-body">
      ${st != null ? `<p class="sm-rating">${stars(st)}<b>${st.toLocaleString('ro-RO')}</b><span>condiții azi</span></p>` : ''}
      ${i.media?.description ? `<p class="sm-text">${esc(i.media.description)}</p>` : ''}
      ${facts([
        ['Pârtii deschise', `${i.openRuns} din ${i.stats?.runs ?? '–'}`],
        ['Zăpadă', r.snowDepthCm != null ? `${r.snowDepthCm} cm` : '–'],
        ['Coadă medie', i.wait != null ? `${Math.round(i.wait)} min` : '–'],
        ['Instalații', i.stats ? `${i.stats.lifts}` : '–'],
        ['Program', r.schedule ? esc(r.schedule) : ''],
        ['Rapoarte (3 h)', `${i.reports}`],
      ])}
      <p class="sm-crowd" style="--t:${tone.rgb}"><span></span>${esc(tone.label)}</p>
    </div>`);
}

export function reportPopup(r: Report, resortName: string) {
  const title = REPORT_LABELS[r.type] ?? r.type;
  const main =
    r.type === 'coada' && r.waitMinutes != null ? `${r.waitMinutes} min la coadă`
    : r.type === 'zapada' && r.snowType ? `Zăpadă ${SNOW_LABELS[r.snowType] ?? r.snowType}`
    : r.type === 'aglomeratie' ? `Aglomerație ${r.crowdLevel} din 5`
    : title;
  return el(`
    ${hero(reportPhoto(r.type, r.snowType), title)}
    <div class="sm-body">
      <p class="sm-big">${esc(main)}</p>
      <p class="sm-muted">${esc(resortName)}, ${ago(r.createdAt)}</p>
      ${r.comment ? `<p class="sm-note">„${esc(r.comment)}”</p>` : ''}
      ${facts([
        ['Aglomerație', `${r.crowdLevel}/5`],
        ['Confirmări', `✓ ${r.stillValid || 0}  ✗ ${r.notValid || 0}`],
        ['Expiră', new Date(r.expiresAt).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })],
      ])}
    </div>`);
}
