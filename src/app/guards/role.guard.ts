import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, take } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { Role } from '../models';

/** Permite accesul doar utilizatorilor autentificați. */
export const authGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(AuthService).currentUser$.pipe(
    take(1),
    map((u) => (u ? true : router.createUrlTree(['/login'], { queryParams: { next: state.url } }))),
  );
};

/** Permite accesul doar rolurilor date (ex. data: { roles: ['operator', 'admin'] }). */
export const roleGuard: CanActivateFn = (route) => {
  const router = inject(Router);
  const roles = (route.data?.['roles'] ?? []) as Role[];
  return inject(AuthService).currentUser$.pipe(
    take(1),
    map((u) => (u && roles.includes(u.role) ? true : router.createUrlTree(['/harta']))),
  );
};
