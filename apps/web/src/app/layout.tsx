import type { Metadata } from "next";
import { Inter, Literata, Lora, Merriweather, Source_Serif_4 } from "next/font/google";
import { AppProviders } from "@/components/shared";
import { APP_NAME, APP_TAGLINE } from "@/constants";
import "./globals.css";

const literata = Literata({
  subsets: ["latin"],
  variable: "--font-literata",
  display: "swap",
});

const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
  display: "swap",
});

const merriweather = Merriweather({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-merriweather",
  display: "swap",
});

const sourceSerif4 = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-source-serif-4",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: APP_NAME,
    template: `%s | ${APP_NAME}`,
  },
  description: APP_TAGLINE,
};

const themeInitScript = `(function(){try{var raw=localStorage.getItem("reamora-settings-v1");var theme="dark";if(raw){var p=JSON.parse(raw);if(p&&p.state&&p.state.theme){var ver=typeof p.version==="number"?p.version:0;theme=ver<2&&p.state.theme==="system"?"dark":p.state.theme;}}var prefersDark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;var isDark=theme==="dark"||(theme==="system"&&prefersDark);document.documentElement.classList.toggle("dark",Boolean(isDark));}catch(e){document.documentElement.classList.add("dark");}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark h-full antialiased ${literata.variable} ${lora.variable} ${merriweather.variable} ${sourceSerif4.variable} ${inter.variable}`}
    >
      <body className="flex min-h-full flex-col">
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
