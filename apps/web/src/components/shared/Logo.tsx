import Link from "next/link";
import { APP_NAME, ROUTES } from "@/constants";
import { cn } from "@/lib/utils";

interface LogoProps {
  href?: string;
  className?: string;
  compact?: boolean;
}

export function Logo({ href = ROUTES.APP_HOME, className, compact = false }: LogoProps) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex flex-col items-center gap-1.5 text-foreground transition-opacity hover:opacity-85",
        className
      )}
      aria-label={`${APP_NAME} home`}
    >
      <svg
        width="34"
        height="30"
        viewBox="0 0 36 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="text-foreground"
      >
        {/* Four-point / five-point editorial star above open book */}
        <path
          d="M18 1.5L19.6 5.6L24 6L20.6 8.8L21.7 13L18 10.6L14.3 13L15.4 8.8L12 6L16.4 5.6L18 1.5Z"
          fill="currentColor"
        />
        {/* Open book left & right pages */}
        <path
          d="M4.5 14.5C9.5 13.8 14.2 15.2 17.2 18.2V28.5C13.8 25.8 9.2 24.8 4.5 25.4V14.5Z"
          fill="currentColor"
        />
        <path
          d="M31.5 14.5C26.5 13.8 21.8 15.2 18.8 18.2V28.5C22.2 25.8 26.8 24.8 31.5 25.4V14.5Z"
          fill="currentColor"
        />
      </svg>
      {!compact && (
        <span className="font-serif text-[22px] font-semibold leading-none tracking-tight text-foreground">
          {APP_NAME}
        </span>
      )}
    </Link>
  );
}
