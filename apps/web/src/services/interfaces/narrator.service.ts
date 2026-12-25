import type { Narrator } from "@/types";

export interface INarratorService {
  listNarrators(): Promise<Narrator[]>;
  getNarratorById(narratorId: string): Promise<Narrator>;
  toggleFavourite(narratorId: string): Promise<Narrator>;
}
