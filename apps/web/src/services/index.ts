import { AuthRestService } from "./rest/auth.rest";
import { CatalogueRestService } from "./rest/catalogue.rest";
import { CollectionsRestService } from "./rest/collections.rest";
import { CompanionRestService } from "./rest/companion.rest";
import { LibraryRestService } from "./rest/library.rest";
import { NarratorRestService } from "./rest/narrator.rest";
import { ProgressRestService } from "./rest/progress.rest";
import { SettingsRestService } from "./rest/settings.rest";
import { StreakRestService } from "./rest/streak.rest";
import { TranslationRestService } from "./rest/translation.rest";

export const authRestService = new AuthRestService();
export const catalogueRestService = new CatalogueRestService();
export const collectionsRestService = new CollectionsRestService();
export const libraryRestService = new LibraryRestService();
export const narratorRestService = new NarratorRestService();
export const progressRestService = new ProgressRestService();
export const companionRestService = new CompanionRestService();
export const settingsRestService = new SettingsRestService();
export const streakRestService = new StreakRestService();
export const translationRestService = new TranslationRestService();

export interface ServiceRegistry {
  auth: AuthRestService;
  catalogue: CatalogueRestService;
  collections: CollectionsRestService;
  library: LibraryRestService;
  narrators: NarratorRestService;
  progress: ProgressRestService;
  companion: CompanionRestService;
  settings: SettingsRestService;
  streak: StreakRestService;
  translation: TranslationRestService;
}

/**
 * Central service registry backed by Supabase Auth & NestJS REST API (`apps/api`).
 */
export const services: ServiceRegistry = {
  auth: authRestService,
  catalogue: catalogueRestService,
  collections: collectionsRestService,
  library: libraryRestService,
  narrators: narratorRestService,
  progress: progressRestService,
  companion: companionRestService,
  settings: settingsRestService,
  streak: streakRestService,
  translation: translationRestService,
};

export * from "./interfaces/auth.service";
export * from "./interfaces/collections.service";
export * from "./interfaces/companion.service";
export * from "./interfaces/library.service";
export * from "./interfaces/narrator.service";
export * from "./interfaces/progress.service";
export * from "./interfaces/settings.service";
