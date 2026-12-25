import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Role } from '../models/types';
import { SessionService } from '../services/session.service';

/** Demo-only gate: sends visitors without the right role to the one-click login page. */
export const roleGuard =
  (role: Exclude<Role, 'public'>): CanActivateFn =>
  (_route, state) => {
    const session = inject(SessionService);
    if (session.role() === role) return true;
    return inject(Router).createUrlTree(['/masuk'], { queryParams: { untuk: role, lanjut: state.url } });
  };
