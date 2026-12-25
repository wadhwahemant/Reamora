import { AppError } from "@/lib/errors";
import { mockNarrators } from "@/mocks";
import type { Narrator } from "@/types";
import type { INarratorService } from "../interfaces/narrator.service";

const delay = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockNarratorService implements INarratorService {
  private narrators: Narrator[] = [...mockNarrators];

  async listNarrators(): Promise<Narrator[]> {
    await delay(150);
    return this.narrators.map((n) => ({ ...n }));
  }

  async getNarratorById(narratorId: string): Promise<Narrator> {
    await delay(100);
    const narrator = this.narrators.find((n) => n.id === narratorId);
    if (!narrator) {
      throw new AppError("Narrator not found.", "NOT_FOUND", 404);
    }
    return { ...narrator };
  }

  async toggleFavourite(narratorId: string): Promise<Narrator> {
    await delay(150);
    const index = this.narrators.findIndex((n) => n.id === narratorId);
    if (index === -1) {
      throw new AppError("Narrator not found.", "NOT_FOUND", 404);
    }
    this.narrators[index] = {
      ...this.narrators[index],
      isFavourite: !this.narrators[index].isFavourite,
    };
    return { ...this.narrators[index] };
  }
}
