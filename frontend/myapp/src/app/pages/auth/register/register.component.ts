import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { RippleModule } from 'primeng/ripple';
import { AppFloatingConfigurator } from '../../../layout/component/app.floatingconfigurator';
import { AuthApiService } from '../../../core/auth/auth-api.service';

@Component({
    selector: 'app-register',
    standalone: true,
    imports: [ButtonModule, InputTextModule, PasswordModule, FormsModule, RouterModule, RippleModule, AppFloatingConfigurator],
    templateUrl: './register.component.html'
})
export class RegisterComponent {
    firstName = '';
    lastName = '';
    email = '';
    password = '';

    isSubmitting = false;
    errorMessage = '';

    private readonly authApi = inject(AuthApiService);
    private readonly router = inject(Router);

    onSubmit(): void {
        this.errorMessage = '';
        this.isSubmitting = true;

        this.authApi
            .register({
                firstName: this.firstName,
                lastName: this.lastName,
                email: this.email,
                password: this.password
            })
            .subscribe({
                next: () => {
                    this.isSubmitting = false;
                    this.router.navigate(['/auth/login']);
                },
                error: (err: unknown) => {
                    this.isSubmitting = false;

                    if (err instanceof HttpErrorResponse && err.status === 409) {
                        this.errorMessage = 'Email already registered.';
                        return;
                    }

                    this.errorMessage = 'Registration failed. Please try again.';
                }
            });
    }
}

