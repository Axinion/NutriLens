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
