# Virtualy Landing Page — Narrative and Implementation Plan

> **Implementation Status (Final):** Seluruh alur cerita dan komponen landing page telah diimplementasikan sesuai desain final Virtualy (termasuk **Splash Screen Royal Blue**, **Navbar kapsul kaca** dengan `virtualy.`, kontrol audio, dan ikon matahari/bulan, **transisi awan & burung**, peluncur **`VirtyGaze`**, **Footer Ilustratif**, serta tautan ke `/simulation`). Rincian teknis terbaru terdokumentasi di `README.md` dan `landing.md`.

## 1. Goal

Build a landing page that explains Virtualy as one connected experience: discover a local fashion store, explore its virtual shop, try a look, and pick up the purchase in person. The page should feel like a guided journey with distinct chapters, inspired by the pacing and clear wayfinding of the GDGoC IPB site.

Use GDGoC IPB as a reference for storytelling structure, chapter markers, bold section titles, visual variety, and clear calls to action. Create original Virtualy layouts and copy; do not reproduce GDGoC’s graphics, illustrations, or colors.

## 2. Decisions to Keep Fixed

- **Keep the current full-screen 3D boutique opening as the first screen.** It remains the entry point and keeps its existing scene, reveal, and role in the experience. Do not replace it with a flat hero or move it later in the page.
- **Keep the current fonts:** Bitter for the brand/display voice and Poppins for interface and body text. Do not replace them or add another font family.
- Keep Virtualy’s own palette: Royal Blue `#4169E1`, Ice `#CFEFF2`, Sky `#8FCDF3`, Cornflower `#6FA8E8`, Navy `#1D3557`, and White. Use the palette to create chapter accents and contrast; do not import GDGoC’s red, yellow, and green system.
- Keep Virty’s established identity: a mostly white bird with Royal Blue and Sky Blue accents.

## 3. Page Story: One Visit, From Discovery to Pickup

| Order | Chapter | What the visitor should understand | Visual direction and handoff |
|---|---|---|---|
| 0 | **Enter Virtualy** | This is a new way to discover local fashion. | Preserve the existing full-screen 3D boutique opening. Keep its current first-screen composition and opening action. Once the visitor moves into the page, reveal the navigation and the next chapter. |
| 1 | **Local fashion, brought closer** | Virtualy connects local fashion brands with people who want to discover them. | A short introduction with one strong headline and a concise explanation. Use a chapter number or marker and a supporting visual from the Virtualy world. Lead into a slim horizontal ticker: **DISCOVER · EXPLORE · TRY · PICK UP**. |
| 2 | **Four steps from map to store** | The full buyer journey is easy to follow. | Use a chapter path inspired by GDGoC’s road motif. Present four numbered stops: find a nearby store on the map; enter its 3D shop; try and combine items; pay online and redeem a pickup voucher in store. A persistent visual panel can change from map to shop to fitting to voucher as each stop becomes active. |
| 3 | **A better shop for both sides** | Buyers and small business owners each get a clear benefit. | Use two substantial, offset story cards rather than generic equal feature tiles. The buyer card focuses on finding and exploring local collections. The owner card focuses on presenting products and managing a store. Give each card its own relevant next action. |
| 4 | **Meet Virty, your shop guide** | Virty can help shoppers search and help verified owners manage products. | Let Virty lead this chapter. Show a short, understandable example: a shopper asks for a blue shirt nearby; Virty finds matching products and stores. Then show the owner-only product and stock actions as a separate example. Avoid implying that Virty can make changes for an unverified owner. |
| 5 | **Step inside the demo shop** | Visitors can experience the 3D shop for themselves. | Bring the story back to the boutique and make the existing teleport/demo shop the payoff. Label it as a sample experience and show what visitors can explore. Keep the action obvious: **Explore the demo shop**. |
| 6 | **Questions and next step** | Visitors know what to do after the tour. | Keep FAQs focused on shopping, pickup vouchers, fitting, and store ownership. End with a clear buyer action and a distinct owner action, then a compact footer with navigation and social links. |

## 4. Chapter Design Language

Borrow the reference site’s sense of progression, not its exact aesthetic. Use a small set of repeatable devices so the page feels connected from chapter to chapter:

- Give each major section a numbered marker and a short chapter label. The number, accent color, and section title should make the current position easy to scan.
- Use a route, stitch line, or store-floor path as the page’s recurring connector. It can shift from map route to aisle line to voucher tear-off, while remaining recognizable as one motif.
- Vary section compositions: a split introduction, a sticky visual with chapter copy, large story cards, then a full-width demo and closing CTA. Avoid making every section the same two-column layout.
- Use large Bitter headings, readable Poppins body copy, high-contrast type, crisp borders, and restrained offset shadows. Let content and imagery provide the interest; reserve decoration for markers and transitions.
- Add a narrow moving ticker only if it stays readable, has a static reduced-motion alternative, and does not compete with the headline.
- Use real product, store, map, and fitting visuals where available. Label illustrative or sample data as a demo; do not invent merchant stories, customer counts, or performance claims.

## 5. Navigation and Calls to Action

Keep navigation short and aligned to the page story:

- **Journey** → Chapter 2
- **For shoppers** → buyer story
- **For store owners** → owner story
- **Meet Virty** → Virty chapter
- **Explore the demo** → demo shop

Use one primary CTA in the opening/navigation and repeat it at the demo chapter. Use a separate owner CTA for sign-in or store setup. Keep FAQ and footer links secondary. All anchors should land with enough top spacing to remain visible beneath the fixed navigation.

## 6. Implementation Sequence

### Phase A — Lock the story and content

1. Agree on the chapter order and write final headings, short descriptions, and CTA labels in the site's language. This plan is in English; the existing Virtualy landing page is in Indonesian.
2. Confirm that each product statement matches the current MVP scope, especially live fitting, pickup vouchers, and Virty permissions.
3. Map every CTA to an existing route or section before styling it.

### Phase B — Establish page structure after the 3D opening

1. Keep the current 3D opening component in place as the first screen.
2. Add chapter landmarks and navigation targets for the sections below it.
3. Build the page rhythm with responsive grids, chapter markers, ticker, story cards, FAQs, and footer before adding decorative motion.

### Phase C — Build the narrative visuals

1. Create the four-stop journey visual and synchronize it with the active chapter on scroll.
2. Add the buyer and owner story cards with distinct actions.
3. Build Virty’s capability example with clear read-only shopper actions and owner-authorized updates.
4. Connect the demo-shop chapter to the existing teleport and simulation experience.

### Phase D — Motion, accessibility, and polish

1. Animate chapter changes with short, calm transitions. Keep scrolling in control of the page; avoid locking the visitor into a long animation.
2. Respect `prefers-reduced-motion`. Keep the story understandable without parallax, ticker motion, or scroll animation.
3. Ensure keyboard focus, link contrast, heading order, image descriptions, and mobile layouts work throughout.
4. Keep the initial 3D scene’s loading and fallback behavior intact while avoiding unnecessary additional 3D scenes below it.

## 7. Completion Criteria

- The original 3D boutique opening is still the first screen and has not been redesigned or replaced.
- Bitter and Poppins remain the only landing-page font families.
- A first-time visitor can explain Virtualy’s journey after one scroll: **find → explore → try → pick up**.
- Buyer and owner paths are visibly distinct, and the owner path does not suggest unauthorized product changes.
- The page uses a consistent chapter system from the introduction through the final CTA.
- The demo-shop action leads to the intended 3D experience, and all navigation targets work on desktop and mobile.
- The page remains understandable with motion disabled and without optional third-party services configured.
