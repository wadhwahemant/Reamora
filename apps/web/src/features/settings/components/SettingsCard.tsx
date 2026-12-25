import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SettingsCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
  className?: string;
}

export function SettingsCard({
  icon,
  title,
  description,
  children,
  className,
}: SettingsCardProps) {
  return (
    <section
      className={cn(
        "flex flex-col rounded-xl border border-border bg-card p-5",
        className
      )}
    >
      <div className="mb-4 flex items-center gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary/75 text-foreground">
          {icon}
        </div>
        <div>
          <h2 className="font-serif text-[20px] font-medium leading-tight text-foreground">
            {title}
          </h2>
          <p className="text-[12px] text-muted-foreground">{description}</p>
        </div>
      </div>

      <div className="divide-y divide-border/70">{children}</div>
    </section>
  );
}
