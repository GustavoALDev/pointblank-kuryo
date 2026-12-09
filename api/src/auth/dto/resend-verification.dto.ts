import { IsEmail, MaxLength } from 'class-validator';

export class ResendVerificationDto {
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(255, { message: 'E-mail muito longo.' })
  email!: string;
}
