import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsString({ message: 'Token inválido.' })
  @IsNotEmpty({ message: 'Token de redefinição ausente.' })
  @MaxLength(256, { message: 'Token inválido.' })
  token!: string;

  @IsString({ message: 'Informe uma nova senha válida.' })
  @MinLength(8, { message: 'A nova senha deve ter no mínimo 8 caracteres.' })
  @MaxLength(72, { message: 'A nova senha deve ter no máximo 72 caracteres.' })
  password!: string;

  @IsString({ message: 'Confirme a nova senha.' })
  @MinLength(8, { message: 'A confirmação de senha deve ter no mínimo 8 caracteres.' })
  @MaxLength(72, { message: 'A confirmação de senha deve ter no máximo 72 caracteres.' })
  confirmPassword!: string;
}
