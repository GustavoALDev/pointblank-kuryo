import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AuthService, LauncherStatusResult } from './auth.service';

@SkipThrottle()
@Controller('launcher')
export class LauncherController {
  constructor(private readonly authService: AuthService) {}

  @Get('status')
  getStatus(): Promise<LauncherStatusResult> {
    return this.authService.getLauncherStatus();
  }
}
