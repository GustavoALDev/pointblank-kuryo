import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @IsString({ message: 'Informe seu usuário ou e-mail.' })
  @IsNotEmpty({ message: 'Informe seu usuário ou e-mail.' })
  @MaxLength(255, { message: 'Usuário ou e-mail muito longo.' })
  username!: string;

  @IsString({ message: 'Informe sua senha.' })
  @IsNotEmpty({ message: 'Informe sua senha.' })
  @MaxLength(72, { message: 'Senha inválida.' })
  password!: string;
}
