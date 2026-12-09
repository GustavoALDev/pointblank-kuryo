import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthApiService, extractApiErrorMessage } from '../../core/auth-api.service';

@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './forgot-password.component.html',
  styleUrl: './forgot-password.component.scss',
})
export class ForgotPasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authApi = inject(AuthApiService);

  readonly loading = signal(false);
  readonly resending = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly needsVerification = signal(false);
  readonly successMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
  });

  submit(): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.needsVerification.set(false);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    const { email } = this.form.getRawValue();
    this.authApi.forgotPassword(email).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.successMessage.set(res.message);
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const msg = extractApiErrorMessage(
          err,
          'Não foi possível enviar o link de troca de senha.',
        );
        this.errorMessage.set(msg);
        this.needsVerification.set(msg.toLowerCase().includes('ainda não foi confirmado'));
      },
    });
  }

  resendVerification(): void {
    if (this.form.controls.email.invalid || this.resending()) {
      return;
    }
    this.resending.set(true);
    this.errorMessage.set(null);

    const { email } = this.form.getRawValue();
    this.authApi.resendVerification(email).subscribe({
      next: (res) => {
        this.resending.set(false);
        this.needsVerification.set(false);
        this.successMessage.set(res.message);
      },
      error: (err: unknown) => {
        this.resending.set(false);
        this.errorMessage.set(
          extractApiErrorMessage(err, 'Não foi possível reenviar a confirmação.'),
        );
      },
    });
  }
}
