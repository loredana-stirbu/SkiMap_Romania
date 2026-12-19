import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AuthService } from '../../services/auth.service';
import { HERO_MEDIA } from '../../data/resort-media';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <div class="split">
      <section class="visual" [style.background-image]="'url(' + hero.photoLarge + ')'">
        <div class="visual-text">
          <h1>Pârtia, înainte să pleci de acasă.</h1>
          <p>Vezi ce pârtii sunt deschise, cât de lungi sunt cozile și unde e liniște, din rapoartele schiorilor aflați acum pe munte.</p>
        </div>
        <a class="credit" [href]="hero.source" target="_blank" rel="noopener">Foto {{ hero.credit }}, {{ hero.license }}</a>
      </section>

      <section class="form-side">
        <div class="form-card">
          <h2>{{ registerMode() ? 'Cont nou' : 'Intră în cont' }}</h2>
          <p class="sub">{{ registerMode() ? 'Cu un cont poți trimite rapoarte și vota rapoartele altora.' : 'Bine ai revenit pe munte.' }}</p>

          <form [formGroup]="form" (ngSubmit)="submit()">
            @if (registerMode()) {
              <mat-form-field appearance="outline"><mat-label>Nume</mat-label><input matInput formControlName="displayName" autocomplete="name" /></mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>Nivel de schi</mat-label>
                <mat-select formControlName="skillLevel">
                  <mat-option value="incepator">Începător</mat-option>
                  <mat-option value="mediu">Mediu</mat-option>
                  <mat-option value="avansat">Avansat</mat-option>
                </mat-select>
              </mat-form-field>
            }
            <mat-form-field appearance="outline"><mat-label>Email</mat-label><input matInput type="email" formControlName="email" autocomplete="email" /></mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Parolă</mat-label>
              <input matInput type="password" formControlName="password" [attr.autocomplete]="registerMode() ? 'new-password' : 'current-password'" />
              <mat-hint>Minimum 6 caractere</mat-hint>
            </mat-form-field>
            @if (error()) { <p class="error">{{ error() }}</p> }
            <button mat-flat-button class="btn-beacon submit" type="submit" [disabled]="form.invalid">
              {{ registerMode() ? 'Creează contul' : 'Intră în cont' }}
            </button>
          </form>

          <p class="switch">
            {{ registerMode() ? 'Ai deja cont?' : 'Nu ai cont?' }}
            <button type="button" (click)="registerMode.set(!registerMode()); error.set('')">
              {{ registerMode() ? 'Intră în cont' : 'Creează unul' }}
            </button>
          </p>
        </div>
      </section>
    </div>
  `,
  styles: `
    :host { display: block; height: 100%; }
    .split { display: grid; grid-template-columns: 1.15fr 1fr; min-height: 100%; }
    .visual { position: relative; background-color: var(--night); background-size: cover; background-position: center; display: flex; align-items: flex-end; isolation: isolate; }
    .visual::before { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(0deg, rgba(16,42,63,.92) 0%, rgba(16,42,63,.35) 55%, rgba(16,42,63,.1) 100%); }
    .visual-text { padding: 48px; color: #fff; max-width: 560px; }
    .visual h1 { font-size: clamp(32px, 4vw, 52px); font-stretch: 125%; font-weight: 850; text-shadow: 0 0 36px rgba(99,210,255,.4); }
    .visual p { margin: 14px 0 0; font-size: 16.5px; color: rgba(255,255,255,.82); max-width: 46ch; }
    .credit { position: absolute; top: 12px; left: 14px; font-size: 11px; color: rgba(255,255,255,.65); text-decoration: none; }
    .form-side { display: grid; place-items: center; padding: 40px 24px; background:
      radial-gradient(600px 300px at 80% 0%, rgba(99,210,255,.16), transparent 70%), var(--snow); }
    .form-card { width: 100%; max-width: 390px; }
    .form-card h2 { font-size: 32px; font-stretch: 122%; font-weight: 850; }
    .sub { margin: 6px 0 24px; color: var(--mist); }
    form { display: flex; flex-direction: column; gap: 4px; }
    .submit { height: 48px; border-radius: 12px; font-weight: 700; font-size: 15px; margin-top: 10px; }
    .error { margin: 0 0 4px; color: var(--danger); font-size: 13.5px; }
    .switch { margin: 20px 0 0; color: var(--mist); font-size: 14px; }
    .switch button { font: inherit; font-weight: 700; color: var(--night-3); background: none; border: 0; cursor: pointer; padding: 0 2px; }
    .switch button:hover { color: var(--night); text-decoration: underline; text-decoration-color: var(--ice); text-underline-offset: 3px; }
    @media (max-width: 860px) {
      .split { grid-template-columns: 1fr; }
      .visual { min-height: 240px; }
      .visual-text { padding: 28px 20px; }
      .visual p { display: none; }
    }
  `,
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  /** ?next=/ruta – unde revenim după login (CF-1.5). */
  next = input<string>('/harta');
  protected hero = HERO_MEDIA;
  protected registerMode = signal(false);
  protected error = signal('');

  form = this.fb.nonNullable.group({
    displayName: [''],
    skillLevel: ['incepator' as const],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  async submit() {
    const v = this.form.getRawValue();
    this.error.set('');
    try {
      if (this.registerMode()) await this.auth.register(v.email, v.password, v.displayName || v.email, v.skillLevel);
      else await this.auth.login(v.email, v.password);
      this.router.navigateByUrl(this.next() || '/harta');
    } catch (e: any) {
      const code = String(e?.code ?? '');
      this.error.set(
        code.includes('invalid-credential') ? 'Email sau parolă greșită. Verifică datele și încearcă din nou.'
        : code.includes('email-already-in-use') ? 'Există deja un cont cu acest email. Intră în cont.'
        : code.includes('weak-password') ? 'Parola e prea scurtă: folosește cel puțin 6 caractere.'
        : 'Nu am putut intra în cont (' + (code || e) + ').',
      );
    }
  }
}
