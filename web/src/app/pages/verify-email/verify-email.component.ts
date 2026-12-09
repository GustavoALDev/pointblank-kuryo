import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthApiService, extractApiErrorMessage } from '../../core/auth-api.service';

@Component({
  selector: 'app-verify-email',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './verify-email.component.html',
  styleUrl: './verify-email.component.scss',
})
export class VerifyEmailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly authApi = inject(AuthApiService);

  readonly status = signal<'loading' | 'success' | 'error'>('loading');
  readonly message = signal('Validando seu link de confirmação...');
  readonly resending = signal(false);
  readonly resendMessage = signal<string | null>(null);

  readonly resendForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
  });

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('token')?.trim() ?? '';
    if (!token) {
      this.status.set('error');
      this.message.set(
        'Link de confirmação ausente ou incompleto. Solicite um novo link abaixo.',
      );
      return;
    }

    this.authApi.verifyEmail(token).subscribe({
      next: (res) => {
        this.status.set('success');
        this.message.set(res.message);
      },
      error: (err: unknown) => {
        this.status.set('error');
        this.message.set(
          extractApiErrorMessage(err, 'Não foi possível confirmar o e-mail.'),
        );
      },
    });
  }

  resend(): void {
    this.resendMessage.set(null);
    if (this.resendForm.invalid) {
      this.resendForm.markAllAsTouched();
      return;
    }

    this.resending.set(true);
    const { email } = this.resendForm.getRawValue();
    this.authApi.resendVerification(email).subscribe({
      next: (res) => {
        this.resending.set(false);
        this.resendMessage.set(res.message);
      },
      error: (err: unknown) => {
        this.resending.set(false);
        this.resendMessage.set(
          extractApiErrorMessage(err, 'Não foi possível reenviar a confirmação.'),
        );
      },
    });
  }
}
