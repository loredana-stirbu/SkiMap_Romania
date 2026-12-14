import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, authState, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updateProfile } from '@angular/fire/auth';
import { Database, listVal, objectVal, ref, set, update } from '@angular/fire/database';
import { Observable, map, of, switchMap } from 'rxjs';
import { AppUser, Role, SkillLevel } from '../models';

/** Autentificare (Firebase Auth) + profilul utilizatorului din /users/{uid}. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private auth = inject(Auth);
  private db = inject(Database);

  readonly currentUser$: Observable<AppUser | null> = authState(this.auth).pipe(
    switchMap((u) => (u ? objectVal<AppUser>(ref(this.db, `users/${u.uid}`)) : of(null))),
  );
  readonly role$: Observable<Role | null> = this.currentUser$.pipe(map((u) => u?.role ?? null));

  /** Utilizatorul curent ca signal (pentru template-uri). */
  readonly user = toSignal(this.currentUser$, { initialValue: null });

  async register(email: string, password: string, displayName: string, skillLevel: SkillLevel = 'incepator') {
    const cred = await createUserWithEmailAndPassword(this.auth, email, password);
    await updateProfile(cred.user, { displayName });
    const profile: AppUser = {
      uid: cred.user.uid,
      displayName,
      email,
      role: 'schior', // rolul implicit; operator/admin se setează doar de un administrator
      skillLevel,
      createdAt: Date.now(),
    };
    await set(ref(this.db, `users/${cred.user.uid}`), profile);
  }

  login(email: string, password: string) {
    return signInWithEmailAndPassword(this.auth, email, password);
  }

  logout() {
    return signOut(this.auth);
  }

  updateProfileData(uid: string, data: Partial<Pick<AppUser, 'skillLevel' | 'favorites' | 'displayName'>>) {
    return update(ref(this.db, `users/${uid}`), data);
  }

  /** Toți utilizatorii – citirea e permisă de reguli doar administratorului. */
  allUsers$(): Observable<AppUser[]> {
    return listVal<AppUser>(ref(this.db, 'users'), { keyField: 'uid' });
  }

  /** Doar pentru administrator (verificat și de Security Rules). */
  setRole(uid: string, role: Role, operatorOf?: string | null) {
    return update(ref(this.db, `users/${uid}`), { role, operatorOf: operatorOf ?? null });
  }
}
