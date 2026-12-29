import { cn } from "@/lib/utils";

export type DeveloperSocialPlatform = "github" | "linkedin" | "x";

export interface DeveloperProfile {
  name: string;
  initials: string;
  role: string;
  socials: ReadonlyArray<{ platform: DeveloperSocialPlatform; href: string }>;
}

const SOCIAL_ICON_LABELS: Record<DeveloperSocialPlatform, string> = {
  github: "GitHub",
  linkedin: "LinkedIn",
  x: "X",
};

export const DEVELOPERS: readonly DeveloperProfile[] = [
  {
    name: "Hemant Wadhwa",
    initials: "HW",
    role: "Developer",
    socials: [
      { platform: "github", href: "https://github.com/wadhwahemant" },
      {
        platform: "linkedin",
        href: "https://www.linkedin.com/in/hemant-wadhwa-5633b3429/",
      },
      { platform: "x", href: "https://x.com/hemant__wadhwa" },
    ],
  },
  {
    name: "Tathagat Aryan",
    initials: "TA",
    role: "Developer",
    socials: [
      { platform: "github", href: "https://github.com/Aryan689t" },
      {
        platform: "linkedin",
        href: "https://www.linkedin.com/in/tathagat-aryan-4993a1286/",
      },
      { platform: "x", href: "https://x.com/Aryan689t" },
    ],
  },
];

function DeveloperSocialIcon({
  platform,
  className,
}: {
  platform: DeveloperSocialPlatform;
  className?: string;
}) {
  switch (platform) {
    case "github":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={cn("fill-current", className)}>
          <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.24 2.75.12 3.04.74.81 1.18 1.83 1.18 3.09 0 4.41-2.69 5.38-5.25 5.67.41.35.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.67.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
        </svg>
      );
    case "linkedin":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={cn("fill-current", className)}>
          <path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z" />
        </svg>
      );
    case "x":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={cn("fill-current", className)}>
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
  }
}

export function DeveloperSocialLinks({
  developer,
  size = "md",
  surfaceClassName,
}: {
  developer: DeveloperProfile;
  size?: "sm" | "md";
  surfaceClassName?: string;
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      {developer.socials.map((social) => {
        const label = SOCIAL_ICON_LABELS[social.platform];
        return (
          <a
            key={social.platform}
            href={social.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${developer.name} on ${label}`}
            title={`${developer.name} · ${label}`}
            className={cn(
              "inline-flex items-center justify-center rounded-full border border-[var(--landing-border)] bg-[var(--landing-bg-secondary)] text-[var(--landing-fg-muted)] transition-colors hover:border-[var(--landing-accent)] hover:text-[var(--landing-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)]",
              size === "sm" ? "h-6 w-6" : "h-7 w-7",
              surfaceClassName
            )}
          >
            <DeveloperSocialIcon
              platform={social.platform}
              className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"}
            />
          </a>
        );
      })}
    </div>
  );
}
