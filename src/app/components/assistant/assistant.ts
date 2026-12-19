import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { AssistantService, ChatAction } from '../../services/assistant.service';

const SUGGESTIONS = [
  'Unde să merg azi dacă sunt începător?',
  'Unde e cea mai mică coadă acum?',
  'Unde e cea mai bună zăpadă?',
  'Cum trimit un raport de pe pârtie?',
];

/** Butonul plutitor și panoul de chat al asistentului, prezente pe toate paginile. */
@Component({
  selector: 'app-assistant',
  template: `
    @if (open()) {
      <section class="panel" role="dialog" aria-label="Asistentul de pârtie">
        <header>
          <div>
            <h2>Asistentul de pârtie</h2>
            <p>Răspunde din datele live ale stațiunilor</p>
          </div>
          @if (chat.messages().length) {
            <button type="button" class="icon" (click)="chat.reset()" title="Conversație nouă" aria-label="Conversație nouă">↺</button>
          }
          <button type="button" class="icon" (click)="open.set(false)" aria-label="Închide asistentul">✕</button>
        </header>

        <div class="log" #log aria-live="polite">
          @if (!chat.messages().length) {
            <p class="hello">Salut! Te pot ajuta să alegi stațiunea de azi sau să afli cum funcționează aplicația.</p>
            <div class="suggest">
              @for (s of suggestions; track s) {
                <button type="button" (click)="send(s)">{{ s }}</button>
              }
            </div>
          }
          @for (m of chat.messages(); track $index) {
            <div class="msg" [class.me]="m.role === 'user'" [class.err]="m.error">
              @if (m.role === 'model' && !m.text && chat.busy()) {
                <span class="typing" aria-label="Asistentul scrie"><i></i><i></i><i></i></span>
              } @else {
                <div class="bubble" [innerHTML]="format(m.text)"></div>
              }
              @if (m.actions?.length) {
                <div class="actions">
                  @for (a of m.actions; track a.kind + a.resortId) {
                    <button type="button" [class.primary]="a.kind === 'traseu'" (click)="act(a)">{{ a.label }}</button>
                  }
                </div>
              }
            </div>
          }
        </div>

        <form (submit)="$event.preventDefault(); send(input.value); input.value = ''">
          <input #input placeholder="Întreabă despre pârtii, cozi, zăpadă…" maxlength="400" [disabled]="chat.busy()" aria-label="Întrebarea ta" />
          <button type="submit" [disabled]="chat.busy()" aria-label="Trimite">➤</button>
        </form>
      </section>
    }

    <button type="button" class="fab" [class.on]="open()" (click)="open.set(!open())" [attr.aria-expanded]="open()" aria-label="Asistentul de pârtie">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z" fill="currentColor"/><circle cx="9" cy="9.5" r="1.3" fill="#102A3F"/><circle cx="12" cy="9.5" r="1.3" fill="#102A3F"/><circle cx="15" cy="9.5" r="1.3" fill="#102A3F"/></svg>
      <span>Asistent</span>
    </button>
  `,
  styleUrl: './assistant.scss',
})
export class AssistantWidget {
  protected chat = inject(AssistantService);
  private router = inject(Router);
  protected open = signal(false);
  protected suggestions = SUGGESTIONS;
  private log = viewChild<ElementRef<HTMLDivElement>>('log');

  constructor() {
    // derulăm la ultimul mesaj pe măsură ce vine răspunsul
    effect(() => {
      this.chat.messages();
      const el = this.log()?.nativeElement;
      if (el) queueMicrotask(() => (el.scrollTop = el.scrollHeight));
    });
  }

  send(text: string) {
    this.chat.ask(text);
  }

  act(a: ChatAction) {
    if (a.kind === 'traseu') this.router.navigate(['/harta'], { queryParams: { route: a.resortId, from: null } });
    else this.router.navigate(['/harta'], { queryParams: { focus: a.resortId } });
  }

  /** Markdown minimal și sigur: textul e escapat, apoi **bold** și liste cu „- ”. */
  format(text: string) {
    const esc = text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
    return esc
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .split('\n')
      .map((l) => (/^\s*[-*•]\s+/.test(l) ? `<span class="li">${l.replace(/^\s*[-*•]\s+/, '')}</span>` : l))
      .join('<br>')
      .replace(/<br>(<span class="li">)/g, '$1')
      .replace(/(<\/span>)<br>/g, '$1');
  }
}
