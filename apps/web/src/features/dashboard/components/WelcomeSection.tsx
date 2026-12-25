interface WelcomeSectionProps {
  userName?: string;
}

export function WelcomeSection({ userName = "Aryan" }: WelcomeSectionProps) {
  return (
    <section
      aria-label="Welcome"
      className="grid grid-cols-1 items-center gap-8 md:grid-cols-[1.35fr_1fr] lg:gap-12"
    >
      <div className="space-y-2.5 pt-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
          AI · BOOKS · IMMERSION
        </p>

        <h1 className="font-serif text-4xl font-medium tracking-[-0.015em] text-foreground sm:text-[46px] sm:leading-[1.08]">
          Welcome back, {userName}.
        </h1>

        <p className="font-serif text-2xl italic leading-snug text-primary sm:text-[26px]">
          Listen to more. Remember more.
        </p>

        <div className="pt-2">
          <div className="h-[2px] w-24 bg-[var(--reamora-accent-soft)]" aria-hidden="true" />
        </div>
      </div>

      {/* Restrained botanical & architectural artwork */}
      <div className="hidden justify-end md:flex">
        <div className="relative h-[196px] w-full max-w-[330px] overflow-hidden rounded-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/welcome-artwork.jpg"
            alt="Botanical stems and minimalist architectural arch illustration"
            className="h-full w-full object-cover object-center opacity-90 mix-blend-multiply dark:opacity-80 dark:mix-blend-normal"
          />
        </div>
      </div>
    </section>
  );
}
