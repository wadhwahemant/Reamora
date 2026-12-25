import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service.js';

export interface HealthStatus {
  status: 'ok';
  service: string;
  databaseConfigured: boolean;
}

@Injectable()
export class AppService {
  constructor(@Optional() private readonly prisma?: PrismaService) {}

  getHello(): string {
    return 'Hello World!';
  }

  getHealth(): HealthStatus {
    return {
      status: 'ok',
      service: 'reamora-api',
      databaseConfigured: this.prisma?.isDatabaseConfigured() ?? false,
    };
  }
}
