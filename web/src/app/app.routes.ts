import { Routes } from '@angular/router';
import { RegisterComponent } from './pages/register/register.component';
import { VerifyEmailComponent } from './pages/verify-email/verify-email.component';
import { ForgotPasswordComponent } from './pages/forgot-password/forgot-password.component';
import { ResetPasswordComponent } from './pages/reset-password/reset-password.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'register' },
  { path: 'register', component: RegisterComponent, title: 'Criar Conta — Point Blank Kuryo' },
  {
    path: 'verify-email',
    component: VerifyEmailComponent,
    title: 'Confirmar E-mail — Point Blank Kuryo',
  },
  {
    path: 'forgot-password',
    component: ForgotPasswordComponent,
    title: 'Trocar Senha — Point Blank Kuryo',
  },
  {
    path: 'reset-password',
    component: ResetPasswordComponent,
    title: 'Nova Senha — Point Blank Kuryo',
  },
  { path: '**', redirectTo: 'register' },
];
