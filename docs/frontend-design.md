# ClaimIt Frontend Design Document

## 1. Product Concept: Property Tag & Secret Stub

ClaimIt is a campus lost-and-found desk built around one security promise: **a finder never exposes their phone number publicly, and a claimant only sees it after proving ownership with one secret word within three attempts**.

The visual language is grounded in **physical campus property tags**—the heavy cardstock tags tied to found items at a university security desk:
- The **upper half of the tag** is public: item title, category mark, public description, where and when it was found, and its current status (`OPEN` or `CLAIMED`).
- A **dashed perforation rule** separates the public tag from the **sealed handover stub**.
- The **stub** holds the security mechanism: three discrete attempt pips (`3 tries max`) and the one-word secret check. Until the owner guesses the word, the finder's phone number stays locked behind the stub. Guessing right unseals the stub and reveals the phone number for immediate handover.

Everything in the UI—from the login specimen tag to every browse row, the claim screen, and the post-item form—uses this two-part **tag + stub** anatomy so the security model is legible at a glance on a 360px phone screen.

---

## 2. Color Palette (6 Named Values)

High-contrast, institutional, phone-legible in daylight—no gradients, no dark-neon, no cream-and-terracotta:

| Token | Name | Hex | Role |
| --- | --- | --- | --- |
| `--bg-canvas` | Cool Stone | `#EDF0F3` | App background; matte desk surface behind tag stock |
| `--bg-surface` | Tag Paper | `#FFFFFF` | Primary cards, forms, and claim ticket surface |
| `--ink-primary` | Carbon Ink | `#12161B` | Headings, body copy, primary borders, active nav |
| `--ink-muted` | Graphite Slate | `#4B5563` | Metadata (location, date), field hints (7.5:1 on white) |
| `--accent-cobalt` | Locker Cobalt | `#0D4F8B` | Primary actions, active focus rings, brand seal (8.3:1 on white) |
| `--status-pine` | Verified Pine | `#0D7A56` | Heartbeat `up`, open/verified phone unseal (5.2:1 on white) |

Semantic feedback accents used strictly for error/limit states (never decorative):
- **Stamp Crimson** (`#B91C1C`): wrong guess, 3-attempt lockout, destructive delete confirmation, heartbeat `down`.
- **Signal Amber** (`#A16207`): heartbeat `degraded` (`db_reachable: false`) and final attempt warning (`1 attempt left`).

---

## 3. Typography Pairing

Two distinct open-licensed font families bundled locally in `frontend/public/fonts/` as `.woff2` files (zero runtime CDN calls):

1. **Display / Headings: Space Grotesk** (`500`, `700`, SIL OFL 1.1)  
   Geometric sans with crisp ink-trap proportions and tight display tracking (`-0.02em`). Used for the `ClaimIt` wordmark, view titles, item tag headings, and the revealed finder phone number.
2. **UI & Body Text: IBM Plex Sans** (`400`, `500`, `600`, SIL OFL 1.1)  
   Neutral humanist grotesque designed for high legibility on small mobile viewports, with clean tabular alignment for dates, attempt counts, and form validation messages.

Type scale (`16px` base, line length capped at `65ch` for prose):
- `2rem` (`32px`, `lh 1.1`): Login hero wordmark / page focal heading
- `1.375rem` (`22px`, `lh 1.2`): Section headings & claim modal item title
- `1.0625rem` (`17px`, `lh 1.35`): Item card titles & primary CTA labels
- `0.9375rem` (`15px`, `lh 1.5`): Descriptions, form inputs (`>= 15px` avoids iOS auto-zoom issues at `16px` on inputs)
- `0.8125rem` (`13px`, `lh 1.4`): Metadata, field helper text, inline validation errors, heartbeat telemetry

Note: Form `<input>`, `<select>`, and `<textarea>` elements use `16px` on mobile to prevent Safari/iOS zoom-on-focus while preserving visual proportion.

---

## 4. Spacing Scale & Structural Geometry

Strict `4px` base grid:
- `4px` (`--sp-1`): Tight inline icon/dot gaps
- `8px` (`--sp-2`): Label-to-input gap, pip spacing
- `12px` (`--sp-3`): Compact control padding, meta row gaps
- `16px` (`--sp-4`): Standard mobile outer gutter and card internal padding
- `24px` (`--sp-6`): Section separation and desktop card padding
- `32px` (`--sp-8`): Major layout block separation
- `48px` (`--sp-12`): Desktop asymmetric split gap

Border & radius discipline (varied intentionally by role, not one uniform soft radius):
- **Property Tags & Claim Ticket**: `4px` crisp corners with `1.5px solid #12161B` (or `#CBD5E1` resting, `#12161B` on active/claim focus) and zero drop-shadow blur; depth comes from solid `2px`/`3px` bottom offset border or background contrast against Cool Stone (`#EDF0F3`).
- **Buttons & Inputs**: `6px` functional radius, `44px` minimum touch target height on mobile.
- **Status Marks / Category Stamps / Heartbeat Pill**: `2px` sharp stamped rectangle for status/category (`OPEN`, `CLAIMED`, `ELECTRONICS`), `9999px` pill exclusively for the live heartbeat indicator and attempt pips so round status dots are unmistakable.

---

## 5. Signature Visual Element

**The Property Tag with Perforated Secret Stub**:
- Top-left corner carries a physical **punched grommet ring** (an SVG `10px` eyelet ring) paired with the item's serial number (`TAG #001`) and a right-aligned **stamped status notch** (`OPEN` in Pine/Cobalt border, `CLAIMED` in muted ink).
- A **dashed perforation divider** (`border-top: 1.5px dashed #CBD5E1` with subtle semicircular side notches) separates public item details from the action/verification stub.
- **Where it appears**:
  1. **Login / Register screen**: A full-scale, non-decorative **Tag Specimen** in the asymmetric left column showing how a found item's public label stays open while the perforated phone stub stays locked behind three attempt pips—immediately explaining the product without marketing copy or fake stats.
  2. **Browse, My Posts & Admin lists**: Every item renders as a compact property tag with the same grommet eyelet, serial index, status stamp, and perforated footer (`This is mine` action or `Your post` / `Claimed` lock state).
  3. **Claim View (the emotional center)**: Expands the property tag into a two-zone handover ticket: public details above the perforation, and below it the **3-Attempt Lock Bar** (three crisp visual pips that turn Crimson on wrong guesses), the single secret-word input, and—on success—a single restrained `220ms` unseal reveal of the finder's phone number with direct tap-to-call and copy actions.

---

## 6. Screen Architecture & Mobile-First Flow

1. **Auth Screen (`GET /auth/me` -> 401)**:
   - Top bar: `ClaimIt` brand mark + `Lost it? ClaimIt.` + live **Heartbeat** badge.
   - Desktop (`>= 900px`): 2-column asymmetric split (`1.05fr` form panel / `0.95fr` Property Tag Specimen explaining the 3-step secret handover).
   - Mobile (`360px+`): Concise brand + 1-line security summary, immediate Login/Register tabbed card (zero scrolling needed to sign in), compact specimen strip below.
   - Explicit inline handling for `429` ("Too many login attempts. Wait a minute before trying again.") and `400` field-level validation errors.

2. **Persistent App Shell (Logged In)**:
   - Sticky top header (`56px` height) with `ClaimIt` mark, primary navigation (`Browse`, `Post Item`, `My Posts`, plus `Admin` only when `role === 'admin'`), and right-side utility cluster: live **Heartbeat** status + compact account menu / drawer (`@username`, `Change password`, `Log out`).
   - Putting **Post Item** as an accessible drawer/view (or crisp primary button `+ Post found item` in the Browse bar + dedicated mobile-friendly tab) keeps the Browse feed immediately scannable on a 360px phone instead of forcing students to scroll past an 8-field form first!

3. **Browse View**:
   - Compact filter strip: search input (filters title, description, location client-side), category horizontal chip scroller (`All`, `Electronics`, `ID Cards`, `Keys`, `Bags`, `Books`, `Clothing`, `Other`), and `Open only` / `All items` toggle.
   - Property Tag list (single column on mobile, responsive 2-column grid on wide desktop `>= 960px` with max container width `1080px`).
   - Each tag enforces rules strictly: `This is mine` is hidden on `is_mine === true` and `status === 'claimed'`.

4. **Claim View (Focal Point)**:
   - Dedicated focused sheet/panel (not a tiny alert) with a clear `Back to items` control.
   - Top half: Item's Property Tag (title, category, description, location, date).
   - Perforated divider with side notches.
   - Bottom stub:
     - **Attempt Meter**: Three distinct pips (`3 attempts allowed` / `2 attempts left` / `1 attempt left` / `Locked — 0 attempts left`).
     - Form: Single labeled input ("Enter the one-word secret detail") + `Check my answer` button.
     - Wrong answer (`correct: false`): updates remaining pips immediately with clear feedback ("Not a match. 2 attempts left.").
     - Lockout (`429`): disables input and states plainly ("No attempts left for this item. Contact a campus admin if you believe this is yours.").
     - Success (`correct: true`): smooth unseal transition (`prefers-reduced-motion` respected) revealing the finder's phone number (`tel:` link + copy-to-clipboard button with confirmation) and refreshes item status to `claimed`.

5. **Post Found Item View**:
   - Clean single-column form (`max-width: 560px`) visually split into **Part 1: Public Tag** (category, title, description with warning not to leak the secret, location, date) and **Part 2: Sealed Verification Stub** (secret detail word with example + finder phone number).
   - Maps backend `400 details: [{field, message}]` directly under the matching input field, preserving user input and showing clear plain-English fixes.

6. **My Posts View**:
   - Lists `GET /items/mine` as Property Tags.
   - Supports **Edit** (`PUT /items/{id}` for `title`, `description`, `location` — only shown cleanly inline or in an edit panel) and **Delete** (`DELETE /items/{id}` with an explicit inline two-step confirmation bar—never `window.confirm()`, never accidental one-click delete).

7. **Admin View (`role === 'admin'` only)**:
   - Lists `GET /admin/items` with search/category filter and an explicit two-step delete confirmation (`Remove item` -> `Confirm remove` / `Cancel`).
   - Clearly notes the privacy boundary: admins see public tags only; secrets and phone numbers are never fetched or shown.

8. **Account / Change Password View**:
   - Clean form for `PATCH /auth/password` (`old_password`, `new_password`) with inline field validation and clear success confirmation.

9. **Heartbeat Indicator (Header & Auth Screen)**:
   - Polls `GET /api/v1/health` every `10s` with a `4s` `AbortController` timeout.
   - Uses `res.text()` then safe `JSON.parse()` so HTML `502 Bad Gateway` responses never throw.
   - States:
     - `checking`: neutral slate dot + `Checking…`
     - `up` (200 + `db_reachable === true`): pulsing pine dot (`prefers-reduced-motion` disables pulse) + `data.hostname` + round-trip ms (e.g. `api-01 · 18 ms`)
     - `degraded` (200 + `db_reachable === false`): static amber dot + `DB degraded`
     - `down` (network error, timeout, or non-2xx): static crimson dot + `Offline` or `Down (502)`

---

## 7. Self-Critique Against Anti-Patterns

Checking our plan line-by-line against every design failure mode:

- **Purple/blue-to-pink gradients, glassmorphism, glowing blobs, gradient text?**  
  *Check*: Zero gradients, zero `backdrop-filter`, zero blobs. Flat solid surfaces (`#FFFFFF` on `#EDF0F3`) with crisp `1.5px` ink rules.
- **Cream + serif + terracotta, or near-black + neon?**  
  *Check*: Cool mineral stone (`#EDF0F3`), carbon ink (`#12161B`), locker cobalt (`#0D4F8B`), and two sans families (Space Grotesk + IBM Plex Sans).
- **Identical rounded cards with soft shadows everywhere / one border-radius on every element?**  
  *Check*: No generic `box-shadow` blobs. Tags use `4px` corners with `1.5px` borders and bottom `2px` hard rule; buttons/inputs use `6px`; status stamps use `2px`; heartbeat & lock pips use `9999px`.
- **ALL-CAPS tracked eyebrow labels above every heading; emoji as icons; `01/02/03` numbering; arrows on every button?**  
  *Critique & Fix*: Initial draft had `"Part 1: Public Tag"` / `"Part 2: Sealed Verification Stub"` and uppercase `OPEN` stamps. Let's make sure we DO NOT put tracked uppercase eyebrow labels above every heading! Keep headings direct sentence-case (`Log in`, `Post a found item`, `Found on campus`). Use crisp `16px`/`18px` inline SVGs for icons (no emojis anywhere), plain descriptive button labels (`Post found item`, `Check my answer`, `This is mine` — zero trailing arrows `->`), and avoid decorative `01/02/03` numbering on non-sequential content.
- **Fade-and-slide-up on every section / hover lift on every card?**  
  *Check*: Zero entrance animations on page/list load, zero card hover lift. Only two intentional motions: the heartbeat `up` dot pulse and the `220ms` phone-stub unseal on a correct claim (both disabled under `prefers-reduced-motion: reduce`).
- **Hero stats, trusted-by strips, testimonials, fake numbers, generic copy?**  
  *Critique & Fix*: Ensure the Login Tag Specimen uses a real structural example clearly labeled as an example of the handover rule (e.g., `"How claiming works"` with the 3-try lock diagram) — NO fake item counts like `"142 items returned"` or `"99.4% match rate"`, and NO generic `"Welcome back!"` or `"Oops, something went wrong"`. Every error message tells the student what failed and what to do next.
- **Default form on a grey background?**  
  *Critique & Fix*: Because the Browse screen originally stacked an 8-field `<PostForm>` directly above `<Items>` in the starter code, on a 360px phone the list was buried under a huge form. Moving `Post found item` to a dedicated view/action button in the Browse header puts the searchable catalog front-and-center on mobile while keeping posting one tap away. Similarly, the Login screen pairs the clean auth card with the signature Property Tag specimen rather than floating a lone centered box on grey.

---

## 8. Visual Direction Exploration & Selection

Two directions were prototyped and rendered at `390px` and `1280px` using local fonts:
- **Direction A (Cool Stone Property Tag)**: `#EDF0F3` canvas, crisp `1.5px` bordered property tags with corner grommet ring, dashed perforation rule, Cobalt (`#0D4F8B`) and Pine (`#0D7A56`) accents, compact `56px` header with integrated heartbeat pill.
- **Direction B (Dark Rail Ledger)**: `#11151C` dark navigation rail with borderless horizontal ledger rows and Forest Pine (`#0B5D46`) active states.

**Selected: Direction A (Cool Stone Property Tag)** — the perforated property-tag geometry makes the two-part security model (public description above, 3-try secret stub below) immediately obvious, while the compact top bar keeps found items above the fold on 360–390px phone screens.

