import { Component, OnInit, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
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
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './reset-password.component.html',
  styleUrl: './reset-password.component.scss',
})
export class ResetPasswordComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly authApi = inject(AuthApiService);

  readonly token = signal('');
  readonly loading = signal(false);
  readonly showPassword = signal(false);
  readonly showConfirmPassword = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group(
    {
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

  ngOnInit(): void {
    const t = this.route.snapshot.queryParamMap.get('token')?.trim() ?? '';
    this.token.set(t);
    if (!t) {
      this.errorMessage.set('Link de redefinição ausente ou inválido. Solicite um novo link.');
    }
  }

  submit(): void {
    this.errorMessage.set(null);
    if (!this.token()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    const { password, confirmPassword } = this.form.getRawValue();
    this.authApi
      .resetPassword({
        token: this.token(),
        password,
        confirmPassword,
      })
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          this.successMessage.set(res.message);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.errorMessage.set(
            extractApiErrorMessage(err, 'Não foi possível atualizar a senha.'),
          );
        },
      });
  }
}
