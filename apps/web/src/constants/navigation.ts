export const ROUTES = {
  HOME_PUBLIC: "/#home",
  ABOUT: "/#about",
  FEATURES: "/#features",
  LANDING_LIBRARY: "/#library",
  HOW_IT_WORKS: "/#how-it-works",
  STORY_WORLD: "/#story-world",
  DEVELOPERS: "/#developers",
  CONTACT: "/#contact",
  LOGIN: "/login",
  SIGNUP: "/signup",
  AUTH_CALLBACK: "/auth/callback",
  FORGOT_PASSWORD: "/forgot-password",
  RESET_PASSWORD: "/reset-password",
  ONBOARDING: "/onboarding",
  APP_HOME: "/home",
  EXPLORE: "/explore",
  E_COLLECTION: "/e-collection",
  LIBRARY: "/library",
  NARRATORS: "/narrators",
  PLAYER: (bookId: string) => `/player/${bookId}`,
  SETTINGS: "/settings",
  PROFILE: "/profile",
  ADMIN: "/admin",
} as const;

export interface NavItem {
  label: string;
  href: string;
  iconName: string;
  description?: string;
}

export const PUBLIC_NAV_ITEMS: NavItem[] = [
  { label: "Features", href: ROUTES.FEATURES, iconName: "Sparkles" },
  { label: "About", href: ROUTES.ABOUT, iconName: "Info" },
];

export const APP_NAV_ITEMS: NavItem[] = [
  { label: "Home", href: ROUTES.APP_HOME, iconName: "Home" },
  { label: "Explore", href: ROUTES.EXPLORE, iconName: "Compass" },
  { label: "E-Collection", href: ROUTES.E_COLLECTION, iconName: "FolderOpen" },
  { label: "My Library", href: ROUTES.LIBRARY, iconName: "Library" },
  { label: "Explore Narrators", href: ROUTES.NARRATORS, iconName: "AudioLines" },
];

export const APP_SECONDARY_NAV_ITEMS: NavItem[] = [
  { label: "Settings", href: ROUTES.SETTINGS, iconName: "Settings" },
  { label: "Profile", href: ROUTES.PROFILE, iconName: "User" },
];
