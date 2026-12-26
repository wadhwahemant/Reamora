# Reamora — Live Demo Guide (60–90 Seconds)

Use this checklist to present Reamora clearly to evaluators in under 90 seconds.

---

## Pre-Demo Checklist

- [ ] Backend running on `http://localhost:5000` (`npm --prefix apps/api run start:dev`) with valid `SARVAM_API_KEY` and Supabase credentials.
- [ ] Frontend running on `http://localhost:3000` (`npm --prefix apps/web run dev`).
- [ ] At least one published catalogue book (or uploaded sample PDF/EPUB) ready in `/explore`.
- [ ] Microphone permissions enabled in the browser for the **Ask Your Narrator** voice question step.

---

## Recommended 60–90 Second Sequence

### 1. Literary Home Sanctuary (0:00 – 0:15)
- **Screen:** `/home`
- **Show:** The atmospheric Reamora layout, **Continue Reading** card, **Your Narrator** card showing the active Bulbul voice, and **Your Library** shelf.
- **Talking point:** *"Reamora turns any PDF, EPUB, or classic into a living audiobook with an AI reading companion."*

### 2. Explore Catalogue & Open-Book Reader (0:15 – 0:30)
- **Screen:** `/explore` → `/player/[bookId]`
- **Show:** Filter or click a published book, open the two-page physical book spread, toggle the collapsible **Chapters** sidebar, and briefly show **Appearance Studio** (`AI Chattiness` + typography).
- **Talking point:** *"Readers can browse curated classics or upload their own books, customize typography, and read in a distraction-free spread."*

### 3. Emotion-Aware Narration & Player Controls (0:30 – 0:50)
- **Screen:** `/player/[bookId]` bottom player bar
- **Show:** Press **Play** to start Bulbul v4 Flash narration with synchronized phrase highlighting. Adjust playback speed (`1x` → `1.25x`), volume slider, and audio segment seek slider (`0:04 / 0:24`).
- **Talking point:** *"Sarvam 105B analyzes narrative tone and pacing ahead of playback so Bulbul adapts its delivery naturally without altering the narrator's voice."*

### 4. Ask Your Narrator & Spoiler Shield (0:50 – 1:20)
- **Screen:** `/player/[bookId]` → **Ask Your Narrator**
- **Show:** Click **Ask Your Narrator** (book pauses automatically), speak or type a question about the current scene (transcribed via **Saaras `saaras:v4`**), receive a grounded **Sarvam 105B** answer spoken back in the **same Bulbul narrator voice**, and point out the **Spoiler Shield** indicator.
- **Talking point:** *"Questions are answered using pgvector retrieval strictly bounded to what you've read so far—never spoiling future chapters."*

### 5. Admin Catalogue Management (Optional 10s Bonus, 1:20 – 1:30)
- **Screen:** `/admin` (logged in as an authorized administrator)
- **Show:** Overview metrics, **Upload a Book** workflow, and **Publish / Unpublish** controls.
