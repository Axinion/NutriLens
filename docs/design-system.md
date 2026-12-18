# Design system

The visual foundation lives in `src/styles/index.css`. System fonts avoid remote downloads. Neutral surfaces, emerald emphasis, soft borders, restrained shadows, rounded cards, and tabular numeric typography form the shared language. Decorative botanical artwork is original local SVG; it is hidden from assistive technology and makes no nutrition claim.

Root tokens define background, surface, soft surface, foreground, secondary text, border, primary/hover/soft colors, illustration colors, and amber/purple/rose accents. `data-theme` selects light/dark; system preference changes are observed while the user selects system mode. Semantic labels accompany statuses; nutrient accent colors identify cards, not good/bad intake.

| Width            | Layout                                                                             |
| ---------------- | ---------------------------------------------------------------------------------- |
| 360px verified   | Single-column page, two nutrient cards per row, bottom navigation with More dialog |
| 768px verified   | Four nutrient cards, two content columns, bottom navigation                        |
| 1024px and wider | Fixed desktop sidebar, full route navigation, content workspace                    |
| 1440px verified  | Full desktop composition with sidebar and two-column dashboard                     |

Shared primitives: shadcn/ui-derived Button composition and Radix Dialog, plus local brand, date selector, meal disclosures and availability cards. Primary controls use at least 44px targets. Labels, visible keyboard focus, skip link, named landmarks, route focus, dialog trapping/restoration, status/error announcements and reduced-motion rules are implemented. The compact privacy button retains an explicit accessible name when its longer visible label is hidden on mobile.

Empty nutrient cards show an em dash and unavailable-intake text. Their decorative dividers are not progress indicators. No fabricated chart, logged meal, streak, target gap, recommendation, or recent-food entry is displayed. Calories are hidden by default and can be enabled in Settings.

Validation includes rendered screenshots in `screenshots/`, all-route automated WCAG A/AA checks, and keyboard flows at the three specified sizes. This is not a full screen-reader audit or a claim of all-device support.

Phase 4 recipes use the same surfaces and controls: a searchable two-column library on wider screens, single-column cards on mobile, and distinct recipe/template views. Ingredient editing and nutrition preview sit side by side above 900px and stack below. Editors and detail dialogs scroll vertically; the five-column nutrition table scrolls inside a labeled keyboard-focusable region. A sticky recipe save/cancel footer keeps actions reachable. Names and provenance wrap; unknown values, known subtotals and coverage use explicit text. Saved and unsaved states have status/error announcements and discard confirmation. All data shown in screenshots comes from verified USDA records in isolated browser contexts.

## Phase 5 insights

Use the existing emerald, neutral surfaces and system typography for a range toolbar, three numeric summary cards, a nutrient chart, target comparison counts, daily values, macro shares and coverage table. Keep denominators, selected dates, unknowns and partial-day context visible. Bar shape/mark plus accompanying text distinguishes completed/partial/known-subtotal data; target comparisons use neutral language without success/failure scoring. No motion, fake data or hidden calorie estimates.

At 360px cards stack and chart/table regions scroll horizontally with keyboard focus; at 768px and 1440px the existing shell and summary grid apply. Charts have an accessible name/description and a linked data table. Row dates open the corresponding actual diary day. Rendered `insights-light-*` and `insights-dark-*` screenshots contain only verified USDA food snapshots; isolated synthetic arithmetic fixtures never become production foods.

## Phase 6 deterministic Coach

Reuse emerald/neutral surfaces, numeric typography, mode buttons and accessible dialogs. Show selected diary day/completion, effective restrictions, nutrient goals, same-field portion/day arithmetic, source/preparation/evidence and optional expanded score explanation. Avoid health grades or color-only judgments. Separate actual diary actions from hypothetical food-detail comparisons, and require an explicit purpose/label review checkbox before confirming a mutation.

At 360px actions stack, headings wrap and comparison tables scroll inside a named keyboard-focusable region; 768/1440px retain the existing shell. Light/dark Coach, filter and confirmation screenshots use real USDA nutrition, not synthetic food data. Tests cover reduced motion, focus restoration, native validity and dialog accessibility. Empty/restricted/error states offer actual catalog, review or settings actions rather than dummy suggestions.
