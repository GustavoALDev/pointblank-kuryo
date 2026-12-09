import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthApiService, extractApiErrorMessage } from '../../core/auth-api.service';

function passwordsMatchValidator(group: AbstractControl): ValidationErrors | null {
  const pass = group.get('password')?.value as string | undefined;
  const confirm = group.get('confirmPassword')?.value as string | undefined;
  if (!pass || !confirm) {
    return null;
  }
  return pass === confirm ? null : { passwordsMismatch: true };
}

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authApi = inject(AuthApiService);

  readonly loading = signal(false);
  readonly resending = signal(false);
  readonly showPassword = signal(false);
  readonly showConfirmPassword = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successInfo = signal<{
    message: string;
    username: string;
    email: string;
    emailSent: boolean;
  } | null>(null);
  readonly resendMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group(
    {
      username: [
        '',
        [
          Validators.required,
          Validators.minLength(3),
          Validators.maxLength(20),
          Validators.pattern(/^[a-zA-Z0-9_.-]+$/),
        ],
      ],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
      password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator },
  );

  get passwordsMismatch(): boolean {
    const confirmCtrl = this.form.controls.confirmPassword;
    return (
      this.form.hasError('passwordsMismatch') &&
      (confirmCtrl.touched || confirmCtrl.dirty)
    );
  }

  submit(): void {
    this.errorMessage.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.authApi.register(this.form.getRawValue()).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.successInfo.set({
          message: res.message,
          username: res.username,
          email: res.email,
          emailSent: res.emailSent,
        });
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(
          extractApiErrorMessage(err, 'Não foi possível criar a conta. Tente novamente.'),
        );
      },
    });
  }

  resendConfirmation(): void {
    const info = this.successInfo();
    if (!info || this.resending()) {
      return;
    }
    this.resending.set(true);
    this.resendMessage.set(null);

    this.authApi.resendVerification(info.email).subscribe({
      next: (res) => {
        this.resending.set(false);
        this.resendMessage.set(res.message);
      },
      error: (err: unknown) => {
        this.resending.set(false);
        this.resendMessage.set(
          extractApiErrorMessage(err, 'Erro ao reenviar o e-mail de confirmação.'),
        );
      },
    });
  }

  resetForm(): void {
    this.form.reset();
    this.errorMessage.set(null);
    this.resendMessage.set(null);
    this.successInfo.set(null);
  }
}
