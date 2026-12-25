import type { IAuthService } from "./interfaces/auth.service";
import type { ICompanionService } from "./interfaces/companion.service";
import type { ILibraryService } from "./interfaces/library.service";
import type { INarratorService } from "./interfaces/narrator.service";
import type { IProgressService } from "./interfaces/progress.service";
import type { ISettingsService } from "./interfaces/settings.service";
import { MockAuthService } from "./mock/auth.mock";
import { MockCompanionService } from "./mock/companion.mock";
import { MockLibraryService } from "./mock/library.mock";
import { MockNarratorService } from "./mock/narrator.mock";
import { MockProgressService } from "./mock/progress.mock";
import { MockSettingsService } from "./mock/settings.mock";

export interface ServiceRegistry {
  auth: IAuthService;
  library: ILibraryService;
  narrators: INarratorService;
  progress: IProgressService;
  companion: ICompanionService;
  settings: ISettingsService;
}

/**
 * Central service registry.
 * Stage 1 uses mock implementations; Phase 8 will swap these for REST API clients.
 */
export const services: ServiceRegistry = {
  auth: new MockAuthService(),
  library: new MockLibraryService(),
  narrators: new MockNarratorService(),
  progress: new MockProgressService(),
  companion: new MockCompanionService(),
  settings: new MockSettingsService(),
};

export * from "./interfaces/auth.service";
export * from "./interfaces/companion.service";
export * from "./interfaces/library.service";
export * from "./interfaces/narrator.service";
export * from "./interfaces/progress.service";
export * from "./interfaces/settings.service";
