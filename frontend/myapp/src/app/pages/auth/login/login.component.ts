import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { RippleModule } from 'primeng/ripple';
import { AppFloatingConfigurator } from '../../../layout/component/app.floatingconfigurator';
import { AuthApiService } from '../../../core/auth/auth-api.service';
import { AuthTokenService } from '../../../core/auth/auth-token.service';

@Component({
    selector: 'app-login',
    standalone: true,
    imports: [ButtonModule, CheckboxModule, InputTextModule, PasswordModule, FormsModule, RouterModule, RippleModule, AppFloatingConfigurator],
    templateUrl: './login.component.html'
})
export class LoginComponent {
    email: string = '';
    password: string = '';
    checked: boolean = false;

    isSubmitting = false;
    errorMessage = '';

    private readonly authApi = inject(AuthApiService);
    private readonly authToken = inject(AuthTokenService);
    private readonly router = inject(Router);

    onSubmit(): void {
        this.errorMessage = '';
        this.isSubmitting = true;

        this.authApi.login({ email: this.email, password: this.password }).subscribe({
            next: (res) => {
                this.isSubmitting = false;
                this.authToken.setAccessToken(res.accessToken);
                this.router.navigate(['/home']);
            },
            error: (err: unknown) => {
                this.isSubmitting = false;

                if (err instanceof HttpErrorResponse && err.status === 401) {
                    this.errorMessage = 'Invalid email or password.';
                    return;
                }

                this.errorMessage = 'Login failed. Please try again.';
            }
        });
    }
}

