import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString({ message: 'Informe um nome de usuário válido.' })
  @MinLength(3, { message: 'O usuário deve ter no mínimo 3 caracteres.' })
  @MaxLength(20, { message: 'O usuário deve ter no máximo 20 caracteres.' })
  @Matches(/^[a-zA-Z0-9_.-]+$/, {
    message: 'O usuário pode conter apenas letras, números, ".", "_" ou "-".',
  })
  username!: string;

  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(255, { message: 'E-mail muito longo.' })
  email!: string;

  @IsString({ message: 'Informe uma senha válida.' })
  @MinLength(8, { message: 'A senha deve ter no mínimo 8 caracteres.' })
  @MaxLength(72, { message: 'A senha deve ter no máximo 72 caracteres.' })
  password!: string;

  @IsString({ message: 'Confirme a senha.' })
  @MinLength(8, { message: 'A confirmação de senha deve ter no mínimo 8 caracteres.' })
  @MaxLength(72, { message: 'A confirmação de senha deve ter no máximo 72 caracteres.' })
  confirmPassword!: string;
}
