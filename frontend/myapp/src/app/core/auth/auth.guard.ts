import { CanActivateChildFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { AuthApiService } from './auth-api.service';
import { AuthTokenService } from './auth-token.service';

export const authGuard: CanActivateChildFn = () => {
    const router = inject(Router);
    const authApi = inject(AuthApiService);
    const authToken = inject(AuthTokenService);

    const token = authToken.getAccessToken();
    if (token) {
        return true;
    }

    // No access token in memory. Try refresh using HttpOnly refresh cookie.
    return authApi.refresh().pipe(
        map((res) => {
            authToken.setAccessToken(res.accessToken);
            return true;
        }),
        catchError(() => {
            authToken.clear();
            router.navigate(['/auth/login']);
            return of(false);
        })
    );
};

