# Reamora — UI/UX Design System

**Product:** Reamora  
**Tagline:** Listen to more. Remember more.  
**Document Type:** Visual Identity & UI/UX Source of Truth  
**Status:** Active (Stage 1 — Frontend-Only Development)

---

## 1. Design Philosophy

Reamora is designed as a quiet, sophisticated literary and listening sanctuary—closer to a curated independent bookshop or print literary journal than a conventional software tool.

### Design Direction
- **Minimalist & Editorial:** Generous whitespace, deliberate typographic hierarchy, and restrained ornamentation.
- **Literary & Timeless:** Classical serif headings paired with clean, legible interface typography.
- **Warm & Welcoming:** Soft parchment and dusty-lavender tones that reduce visual fatigue during long reading and listening sessions.
- **Subtle Brutalist Influence:** Crisp `1px` structural hairlines, flat surfaces without heavy drop shadows, and honest, functional geometry.
- **Listening-First Calm:** Every control serves reading, listening, or comprehension without competing for attention.

### What to Avoid
- Cartoonish illustrations or playful mascot graphics.
- Excessively rounded, bubbly containers (except intentional pill controls like search inputs, active nav pills, and primary floating CTAs).
- Generic SaaS dashboard aesthetics (metric tiles, dense charts, neon badges).
- Excessive gradients or glassmorphism.
- Bright, saturated, or high-glare colours.
- Heavy drop shadows or elevated card stacks.
- Unnecessary decorative cards or oversized icons.

---

## 2. Colour Palette

Derived directly from the Reamora visual reference, the palette balances warm parchment with muted dusty-lavender and deep plum accents.

| Token | Role | Hex | Usage |
|---|---|---|---|
| `--reamora-bg` | Main Background | `#F5EDE6` | Primary application canvas (warm ivory / parchment) |
| `--reamora-surface` | Card / Surface | `#FAF6F2` | Book cards, Continue Listening card, inputs, dialogs |
| `--reamora-surface-elevated` | Subtle Hover / Alt Surface | `#F1E7DF` | Hover states on soft ivory surfaces |
| `--reamora-sidebar` | Sidebar Background | `#E4D5D8` | Fixed left navigation rail (muted dusty lavender-pink) |
| `--reamora-sidebar-active` | Active Nav Pill | `#D4C2C7` | Active navigation item pill inside the sidebar |
| `--reamora-accent` | Primary Accent | `#76546F` | Primary CTA buttons, progress bar fill, italic tagline |
| `--reamora-accent-hover` | Accent Hover | `#64455E` | Hover state for primary plum buttons |
| `--reamora-accent-soft` | Subtle Accent | `#B8A3B3` | Decorative underline, muted highlights |
| `--reamora-text-primary` | Primary Text | `#171414` | Headings, book titles, active labels, dark avatars |
| `--reamora-text-secondary` | Secondary Text | `#77706F` | Authors, metadata, eyebrow text, inactive icons |
| `--reamora-border` | Structural Border | `#D9CEC8` | `1px` hairlines, card borders, dividers, input outlines |
| `--reamora-destructive` | Destructive / Error | `#9E3F3F` | Muted crimson for validation and error states |

### CSS Variables

```css
:root {
  --background: #f5ede6;
  --foreground: #171414;
  --card: #faf6f2;
  --card-foreground: #171414;
  --popover: #faf6f2;
  --popover-foreground: #171414;
  --primary: #76546f;
  --primary-foreground: #faf6f2;
  --secondary: #e4d5d8;
  --secondary-foreground: #171414;
  --muted: #efe5dc;
  --muted-foreground: #77706f;
  --accent: #e4d5d8;
  --accent-foreground: #171414;
  --border: #d9cec8;
  --input: #d9cec8;
  --ring: #76546f;
  --sidebar: #e4d5d8;
  --sidebar-foreground: #171414;
  --sidebar-accent: #d4c2c7;
  --sidebar-accent-foreground: #171414;
  --sidebar-border: #d2c1c5;
}
```

Dark mode tokens may be introduced later as a deep espresso-plum palette (`#171414` canvas, `#221C1E` surface, `#2A2226` sidebar) preserving the same muted warmth.

---

## 3. Typography

Reamora pairs an editorial serif with a clean humanist sans-serif.

### Font Families
- **Editorial Serif (`--font-serif`):** `Cormorant Garamond` (fallback: `Playfair Display`, `Georgia`, `serif`)
  - Used for: Page greetings (`Welcome back, Aryan.`), section headings (`Recently Uploaded Books`), brand wordmark (`Reamora`), featured book titles, and italic brand statements (`Listen to more. Remember more.`).
- **Interface Sans (`--font-sans`):** `Inter` (fallback: `system-ui`, `sans-serif`)
  - Used for: Navigation items, buttons, search inputs, author names, progress percentages, timestamps, and metadata.

### Type Scale & Hierarchy
| Element | Font | Size | Weight | Tracking | Colour |
|---|---|---|---|---|---|
| Eyebrow label | Sans | `11px–12px` | `500` | `0.18em` (uppercase) | `#77706F` |
| Welcome heading | Serif | `36px–48px` (`2.25rem–3rem`) | `500–600` | `-0.015em` | `#171414` |
| Brand statement | Serif (Italic) | `22px–28px` (`1.375rem–1.75rem`) | `400` | `0` | `#76546F` |
| Section heading | Serif | `24px–28px` (`1.5rem–1.75rem`) | `500` | `-0.01em` | `#171414` |
| Card title (featured) | Serif | `18px–20px` | `600` | `0` | `#171414` |
| Card title (grid) | Sans | `14px–15px` | `500` | `0` | `#171414` |
| Metadata / Author | Sans | `12px–13px` | `400` | `0` | `#77706F` |
| Navigation item | Sans | `14px` | `400–500` | `0` | `#171414` / `#77706F` |

---

## 4. Layout and Spacing

- **Sidebar:** Fixed left rail on desktop (`200px` width, `#E4D5D8` background), collapsing into a slide-over `Sheet` drawer on tablet/mobile (`< 1024px`).
- **Topbar:** `64px` height, aligned with main content padding. Features a subtle horizontal hairline rule on the left, and right-aligned search bar, vertical divider (`16px` height), theme toggle, and user menu.
- **Main Content Area:** Warm parchment (`#F5EDE6`) with generous horizontal padding (`24px` mobile, `40px–48px` desktop) and max content width (`1200px`).
- **Grid & Columns:**
  - Welcome + Artwork: 12-column or asymmetric 2-column split (`~60%` typography left, `~40%` restrained artwork right).
  - Continue Listening: Compact horizontal card (`max-width: 640px`), `16px` internal padding.
  - Recently Uploaded Books: 4-column grid on desktop (`grid-cols-4`, `20px` gap), 2 columns on tablet (`sm:grid-cols-2`), 1 column on mobile (`grid-cols-1`).
- **Border & Radius Conventions:**
  - Cards: `12px` (`rounded-xl`), `1px solid #D9CEC8`, flat surface (`shadow-none`).
  - Cover thumbnails: `8px` (`rounded-lg`).
  - Search input, active nav pill, and primary floating CTA: `9999px` (`rounded-full`).

---

## 5. Component Design Language

- **Sidebar Navigation:** Minimal icon + label rows (`14px` gap). Active item uses a full-pill `#D4C2C7` background with `#171414` text; inactive items use muted text with subtle hover darkening.
- **Topbar:** Uncluttered utility bar. Search input is pill-shaped (`rounded-full`), `#FAF6F2` background, `1px solid #D9CEC8` border.
- **Buttons:**
  - Primary CTA (`Upload a Book`): Solid `#76546F`, `#FAF6F2` text, pill-shaped (`rounded-full`), subtle hover darken (`#64455E`).
  - Circular Play/Pause buttons: `36px–40px` (compact) or `44px` (Continue Listening), `#FAF6F2` fill, `1px solid #D9CEC8` border, `#171414` icon.
  - Ghost/Text links (`View all →`, `Resume →`): Clean text with subtle arrow shift on hover.
- **Book Cards:** Soft ivory (`#FAF6F2`) container with `1px solid #D9CEC8` border, square/4:3 cover artwork on top, title + author + circular play button in the middle, and a thin `3px` progress bar (`#E4D5D8` track, `#76546F` fill) + percentage label at the bottom.
- **Progress Indicators:** Flat, minimal `3px` horizontal bar without rounded-box clutter or stripes.
- **User Avatars:** `32px` solid `#171414` circle with centred ivory initial (`#FAF6F2`) and a subtle chevron-down indicator.
- **Section Headings:** Serif heading on the left, optional `View all →` action on the right, `16px–20px` bottom margin.
- **Empty States:** Calm editorial message with a single clear action (e.g., `Upload a Book`), never cartoonish graphics.

---

## 6. Imagery

Reamora's visual language pairs literary cover art with restrained botanical and architectural motifs:
- **Book Cover Artwork:** Realistic, atmospheric cover art—never flat coloured placeholder rectangles. Covers should be framed cleanly with `rounded-lg` corners and `object-cover`.
- **Botanical & Architectural Artwork:** Muted dusty-plum and parchment compositions (e.g., pressed botanical stems against soft architectural arches) placed thoughtfully in editorial spaces such as the Welcome section.
- **Restraint:** Imagery must complement the `#F5EDE6` / `#E4D5D8` / `#76546F` palette and never overpower typography.

---

## 7. Responsive Behaviour

- **Desktop (`>= 1024px`):** Fixed `200px` left sidebar, full topbar with hairline rule, 2-column Welcome + Artwork header, 4-column book grid, bottom-right floating `Upload a Book` button.
- **Tablet (`768px – 1023px`):** Sidebar collapses to a hamburger trigger in the topbar opening a `Sheet` drawer. Welcome section keeps balanced spacing; book grid adapts to 2 columns.
- **Mobile (`< 768px`):** Single-column layout. Hamburger menu in topbar, compact search bar, Welcome heading scales down gracefully (`text-3xl`), decorative artwork hides or stacks subtly, Continue Listening card stacks cleanly, book grid becomes 1 column, and `Upload a Book` remains accessible at bottom-right.

---

## 8. Design Consistency Rules

All future Reamora screens (Explore, Library, Explore Narrators, Book Player, Story Companion, Settings, Profile) **must** follow these rules:
1. Use only the CSS variables and tokens defined in this document and `src/styles/tokens.css`.
2. Preserve the `Cormorant Garamond` (editorial serif) + `Inter` (interface sans) pairing.
3. Prefer `1px solid #D9CEC8` borders over drop shadows for surface separation.
4. Keep the `#E4D5D8` sidebar and `#F5EDE6` main canvas consistent across all authenticated app routes.
5. Never invent unrequested metric cards, noisy badges, or saturated colours.
6. Maintain generous whitespace and accessible contrast (`>= 4.5:1` for body text).
