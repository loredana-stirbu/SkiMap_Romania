import { Injectable, inject, signal } from '@angular/core';
import { FirebaseApp } from '@angular/fire/app';
import { GoogleAIBackend, getAI, getGenerativeModel, type Content } from 'firebase/ai';
import { toSignal } from '@angular/core/rxjs-interop';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { ReportService } from './report.service';
import { PISTE_GROUPS, ResortInsightsService, crowdTone } from './resort-insights.service';
import { Report } from '../models';

export interface ChatAction {
  kind: 'traseu' | 'harta';
  resortId: string;
  label: string;
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
  actions?: ChatAction[];
  error?: boolean;
}

const LEVEL_LABELS: Record<string, string> = { incepator: 'începător', mediu: 'mediu', avansat: 'avansat' };

/**
 * „Asistentul de pârtie”: chat cu Gemini prin Firebase AI Logic (Gemini Developer API, nivelul gratuit).
 * La fiecare întrebare modelul primește datele live din aplicație (stațiuni, pârtii deschise, zăpadă,
 * aglomerație, cozi, rapoarte recente), deci răspunde din datele reale, nu din memorie.
 * Răspunsul poate conține marcaje [[traseu:ID]] / [[harta:ID]], pe care interfața le face butoane.
 */
@Injectable({ providedIn: 'root' })
export class AssistantService {
  private app = inject(FirebaseApp);
  private auth = inject(AuthService);
  private insights = inject(ResortInsightsService).insights;
  private reports = toSignal(inject(ReportService).activeReports$(), { initialValue: [] as Report[] });
  private ai = getAI(this.app, { backend: new GoogleAIBackend() });

  readonly messages = signal<ChatMessage[]>([]);
  readonly busy = signal(false);

  async ask(question: string) {
    const q = question.trim();
    if (!q || this.busy()) return;
    const history: Content[] = this.messages()
      .filter((m) => !m.error)
      .map((m) => ({ role: m.role, parts: [{ text: m.text }] }));
    this.messages.update((m) => [...m, { role: 'user', text: q }, { role: 'model', text: '' }]);
    this.busy.set(true);
    try {
      await this.send(environment.assistant.model, history, q).catch((e) => {
        // dacă modelul principal nu e disponibil (cotă, model retras), încercăm modelul mai mic
        if (this.lastText()) throw e;
        return this.send(environment.assistant.fallbackModel, history, q);
      });
      this.finish();
    } catch (e: any) {
      console.error('[Asistent]', e);
      this.setLast({
        role: 'model',
        error: true,
        text: String(e?.message ?? e).includes('App Check')
          ? 'Asistentul nu e încă activ în proiectul Firebase (App Check). Încearcă din nou peste câteva minute.'
          : 'Asistentul nu a putut răspunde acum. Verifică conexiunea și încearcă din nou.',
      });
    } finally {
      this.busy.set(false);
    }
  }

  reset() {
    this.messages.set([]);
  }

  private async send(modelName: string, history: Content[], q: string) {
    const model = getGenerativeModel(this.ai, {
      model: modelName,
      systemInstruction: this.systemPrompt(),
      generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
    });
    const chat = model.startChat({ history });
    const result = await chat.sendMessageStream(q);
    let text = '';
    for await (const chunk of result.stream) {
      text += chunk.text();
      this.setLast({ role: 'model', text: stripTags(text) });
    }
    this.raw = text;
  }

  private raw = '';

  private lastText() {
    return this.messages().at(-1)?.text ?? '';
  }

  private setLast(msg: ChatMessage) {
    this.messages.update((m) => [...m.slice(0, -1), msg]);
  }

  /** La final transformăm marcajele [[traseu:ID]] / [[harta:ID]] în butoane. */
  private finish() {
    const names = new Map(this.insights().map((i) => [i.resort.id, i.resort.name]));
    const actions: ChatAction[] = [];
    for (const m of this.raw.matchAll(/\[\[(traseu|harta):([a-z0-9-]+)\]\]/g)) {
      const name = names.get(m[2]);
      if (!name || actions.some((a) => a.kind === m[1] && a.resortId === m[2])) continue;
      actions.push({ kind: m[1] as ChatAction['kind'], resortId: m[2], label: m[1] === 'traseu' ? `Du-mă la ${name}` : `${name} pe hartă` });
    }
    this.setLast({ role: 'model', text: stripTags(this.raw), actions });
  }

  private systemPrompt(): string {
    const now = new Date();
    const user = this.auth.user();
    const resorts = this.insights().map((i) => {
      const s = i.stats;
      const reps = this.reports()
        .filter((r) => r.resortId === i.resort.id)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 4)
        .map((r) => `${r.type}${r.waitMinutes != null ? ` ${r.waitMinutes} min` : ''}${r.snowType ? ` ${r.snowType}` : ''}, aglomerație ${r.crowdLevel}/5, acum ${Math.round((now.getTime() - r.createdAt) / 60000)} min${r.comment ? `: „${r.comment}”` : ''}`);
      return {
        id: i.resort.id,
        nume: i.resort.name,
        deschisa: i.resort.isOpen,
        program: i.resort.schedule ?? null,
        stratZapadaCm: i.resort.snowDepthCm ?? null,
        partiiDeschise: `${i.openRuns} din ${s?.runs ?? '?'}`,
        kmDeschisi: Math.round(i.openKm * 10) / 10,
        kmPeDificultate: s ? Object.fromEntries(PISTE_GROUPS.map((g) => [g.label, Math.round(s.kmByGroup[g.key] * 10) / 10])) : null,
        instalatii: s?.lifts ?? null,
        aglomeratieMedie: i.crowd == null ? null : Math.round(i.crowd * 10) / 10,
        aglomeratie: crowdTone(i.crowd).label,
        coadaMedieMin: i.wait == null ? null : Math.round(i.wait),
        rapoarteUltimele3h: i.reports,
        rapoarteRecente: reps,
      };
    });

    return `Ești „Asistentul de pârtie” din aplicația SkiMap România (proiect de facultate, echipa BigFoot).
Răspunzi în limba română, scurt și prietenos (cel mult 6–8 rânduri), fără să inventezi date.

Folosește DOAR datele live de mai jos pentru starea stațiunilor. Dacă o informație lipsește, spune că nu o ai.
Pentru recomandări: începătorii au nevoie de pârtii verzi și albastre deschise, nivelul mediu de roșii, avansații de negre.
Ține cont de aglomerație (1 = liniște, 5 = foarte aglomerat), de coada medie și de stratul de zăpadă.
Nu știi unde se află utilizatorul; dacă întreabă de distanță, spune că „Du-mă acolo” calculează traseul de la poziția lui.

Când recomanzi sau discuți o stațiune anume, adaugă la finalul răspunsului marcajul [[traseu:ID]] (buton „Du-mă acolo”)
și/sau [[harta:ID]] (buton „Vezi pe hartă”), cu ID-ul din date (ex. [[traseu:sinaia]]). Nu explica marcajele.

Despre aplicație (pentru întrebări de folosire):
- Harta arată toate domeniile schiabile din România (date OpenStreetMap); starea pârtiilor o pun operatorii stațiunilor din aplicație (cele din DATE LIVE). Pentru celelalte domenii avem doar harta pârtiilor.
- Un raport (coadă, aglomerație, zăpadă, pericol) se trimite din pagina Hartă → „Raportează de pe pârtie”, cu click pe hartă pe locul unde ești.
- Raportul e acceptat doar dacă punctul e într-un domeniu schiabil (toleranță 300 m); maximum un raport la 5 minute de cont.
- Rapoartele expiră după 3 ore; alți schiori le pot vota „încă valabil” / „nu mai e”; nu îți poți vota propriul raport.
- „Unde schiez azi?” dă un scor din 100: pârtii potrivite (35%), aglomerație (25%), cozi (15%), zăpadă (15%), drum (10%).
- Harta și starea pârtiilor se văd fără cont; contul trebuie pentru rapoarte, vot și recomandări.

Utilizator: ${user ? `${user.displayName}, nivel ${LEVEL_LABELS[user.skillLevel] ?? user.skillLevel}` : 'neautentificat (nivel necunoscut – întreabă-l dacă e relevant)'}.
Data și ora: ${now.toLocaleString('ro-RO', { dateStyle: 'full', timeStyle: 'short' })}.

DATE LIVE:
${JSON.stringify(resorts)}`;
  }
}

function stripTags(text: string) {
  return text.replace(/\[\[(traseu|harta):[^\]]*\]\]/g, '').replace(/\[\[[^\]]*$/, '').trim();
}
