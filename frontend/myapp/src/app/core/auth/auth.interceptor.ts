import { HttpErrorResponse, HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, from, switchMap, throwError } from 'rxjs';
import { AuthApiService } from './auth-api.service';
import { AuthTokenService } from './auth-token.service';

function getPathname(url: string): string | null {
    // Handle both relative URLs (`/api/...`) and absolute URLs (`http://host/api/...`)
    try {
        const parsed = new URL(url);
        return parsed.pathname;
    } catch {
        return url.startsWith('/') ? url : null;
    }
}

function isAuthEndpoint(pathname: string | null): boolean {
    return !!pathname && pathname.startsWith('/api/auth/');
}

function isApiEndpoint(pathname: string | null): boolean {
    return !!pathname && pathname.startsWith('/api/');
}

let refreshInFlight: ReturnType<AuthApiService['refresh']> | null = null;

export const authInterceptor: HttpInterceptorFn = (req: HttpRequest<unknown>, next: HttpHandlerFn) => {
    const router = inject(Router);
    const authApi = inject(AuthApiService);
    const authToken = inject(AuthTokenService);

    const pathname = getPathname(req.url);

    // Only auth endpoints need cookies (refresh token is HttpOnly cookie)
    const withCredsReq = isAuthEndpoint(pathname) ? req.clone({ withCredentials: true }) : req;

    // Attach Authorization for API calls (except auth endpoints)
    const accessToken = authToken.getAccessToken();
    const authReq =
        accessToken && isApiEndpoint(pathname) && !isAuthEndpoint(pathname)
            ? withCredsReq.clone({ setHeaders: { Authorization: `Bearer ${accessToken}` } })
            : withCredsReq;

    return next(authReq).pipe(
        catchError((err: unknown) => {
            if (!(err instanceof HttpErrorResponse) || err.status !== 401) {
                return throwError(() => err);
            }

            // Never try refresh loops on auth endpoints themselves
            if (isAuthEndpoint(pathname)) {
                authToken.clear();
                router.navigate(['/auth/login']);
                return throwError(() => err);
            }

            // Prevent infinite retry for the same request
            if (req.headers.has('x-refresh-attempted')) {
                authToken.clear();
                router.navigate(['/auth/login']);
                return throwError(() => err);
            }

            if (!refreshInFlight) {
                refreshInFlight = authApi.refresh();
            }

            return refreshInFlight.pipe(
                finalize(() => {
                    refreshInFlight = null;
                }),
                switchMap((res) => {
                    authToken.setAccessToken(res.accessToken);
                    const retried = req.clone({
                        setHeaders: {
                            Authorization: `Bearer ${res.accessToken}`,
                            'x-refresh-attempted': 'true'
                        }
                    });
                    return next(retried);
                }),
                catchError((refreshErr: unknown) => {
                    authToken.clear();
                    router.navigate(['/auth/login']);
                    return throwError(() => refreshErr);
                })
            );
        })
    );
};
