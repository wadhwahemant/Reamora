import type { Metadata } from "next";
import {
  Instrument_Serif,
  Inter,
  Literata,
  Lora,
  Manrope,
  Merriweather,
  Source_Serif_4,
} from "next/font/google";
import { AppProviders } from "@/components/shared";
import { APP_NAME, APP_TAGLINE } from "@/constants";
import "./globals.css";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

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

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem("reamora-settings-v1");var theme="dark";if(raw){var parsed=JSON.parse(raw);if(parsed&&parsed.state&&parsed.state.theme){var ver=typeof parsed.version==="number"?parsed.version:0;theme=ver<2&&parsed.state.theme==="system"?"dark":parsed.state.theme;}}var prefersDark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;var isDark=theme==="dark"||(theme==="system"&&prefersDark);document.documentElement.classList.toggle("dark",Boolean(isDark));document.documentElement.style.colorScheme=isDark?"dark":"light";}catch(e){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`dark h-full antialiased ${instrumentSerif.variable} ${manrope.variable} ${literata.variable} ${lora.variable} ${merriweather.variable} ${sourceSerif4.variable} ${inter.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
