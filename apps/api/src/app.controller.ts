import { Controller, Get } from '@nestjs/common';
import { AppService, type HealthStatus } from './app.service.js';
import { Public } from './common/decorators/public.decorator.js';
import { SkipEnvelope } from './common/decorators/skip-envelope.decorator.js';

@Public()
@SkipEnvelope()
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  getHealth(): HealthStatus {
    return this.appService.getHealth();
  }
}
