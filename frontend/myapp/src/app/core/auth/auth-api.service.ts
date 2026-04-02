import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { AccessTokenResponse, LoginRequest, RegisterRequest } from './models/auth.models';

@Injectable({ providedIn: 'root' })
export class AuthApiService {
    private readonly http = inject(HttpClient);
    // Spring Cloud Gateway base URL (dev)
    private readonly apiBaseUrl = 'http://localhost:8080';

    private endpoint(path: string): string {
        return `${this.apiBaseUrl}${path}`;
    }

    register(body: RegisterRequest): Observable<void> {
        return this.http.post<void>(this.endpoint('/api/auth/register'), body);
    }

    login(body: LoginRequest): Observable<AccessTokenResponse> {
        return this.http.post<AccessTokenResponse>(this.endpoint('/api/auth/login'), body);
    }

    refresh(): Observable<AccessTokenResponse> {
        return this.http.post<AccessTokenResponse>(this.endpoint('/api/auth/refresh'), {});
    }

    logout(): Observable<void> {
        return this.http.post<void>(this.endpoint('/api/auth/logout'), {});
    }
}
