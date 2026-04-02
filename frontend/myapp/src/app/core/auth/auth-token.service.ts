import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class AuthTokenService {
    private accessToken: string | null = null;

    getAccessToken(): string | null {
        return this.accessToken;
    }

    setAccessToken(token: string | null): void {
        this.accessToken = token;
    }

    clear(): void {
        this.accessToken = null;
    }
}

