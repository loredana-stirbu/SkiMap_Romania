import { Component, inject } from '@angular/core';
import { AssistantWidget } from './components/assistant/assistant';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AssistantWidget],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected auth = inject(AuthService);
  private router = inject(Router);

  roleLabel(role: string) {
    return ({ schior: 'Schior', operator: 'Operator pârtie', admin: 'Administrator' } as Record<string, string>)[role] ?? role;
  }

  async logout() {
    await this.auth.logout();
    this.router.navigate(['/harta']);
  }
}
