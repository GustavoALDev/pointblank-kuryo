import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class VerifyEmailDto {
  @IsString({ message: 'Token inválido.' })
  @IsNotEmpty({ message: 'Token de confirmação ausente.' })
  @MaxLength(256, { message: 'Token inválido.' })
  token!: string;
}
