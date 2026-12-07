import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  template: `
    <div class="card">
      <h2>{{ registerMode() ? 'Cont nou' : 'Autentificare' }}</h2>
      <form [formGroup]="form" (ngSubmit)="submit()">
        @if (registerMode()) {
          <mat-form-field><mat-label>Nume</mat-label><input matInput formControlName="displayName" /></mat-form-field>
          <mat-form-field>
            <mat-label>Nivel de schi</mat-label>
            <mat-select formControlName="skillLevel">
              <mat-option value="incepator">Începător</mat-option>
              <mat-option value="mediu">Mediu</mat-option>
              <mat-option value="avansat">Avansat</mat-option>
            </mat-select>
          </mat-form-field>
        }
        <mat-form-field><mat-label>Email</mat-label><input matInput type="email" formControlName="email" /></mat-form-field>
        <mat-form-field><mat-label>Parolă (min. 6 caractere)</mat-label><input matInput type="password" formControlName="password" /></mat-form-field>
        @if (error()) { <p class="error">{{ error() }}</p> }
        <button mat-flat-button type="submit" [disabled]="form.invalid">{{ registerMode() ? 'Creează cont' : 'Intră în cont' }}</button>
      </form>
      <button mat-button (click)="registerMode.set(!registerMode())">
        {{ registerMode() ? 'Am deja cont' : 'Nu am cont – înregistrare' }}
      </button>
    </div>
  `,
  styles: `.card{max-width:380px;margin:40px auto;padding:24px;border:1px solid #dde3ea;border-radius:12px;background:#fff}
           form{display:flex;flex-direction:column}.error{color:#b5475b;font-size:13px}`,
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  /** ?next=/ruta – unde revenim după login (CF-1.5). */
  next = input<string>('/harta');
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
      this.error.set(e?.code?.includes('invalid-credential') ? 'Email sau parolă greșite.' : 'Operația a eșuat: ' + (e?.code ?? e));
    }
  }
}
