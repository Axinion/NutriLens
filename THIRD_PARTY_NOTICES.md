# Third-party notices

No code, artwork, branding, or food catalog from the six reference tracker repositories is incorporated. See `docs/repository-review.md` for the pinned research and decisions.

Dependencies are free open-source packages pinned in `package-lock.json`. The complete package/version/license inventory and installed license-file hashes are generated with `npm run licenses` in `docs/dependency-licenses.json` and `.md`. Runtime dependencies include React/React DOM, React Router, Radix UI, Lucide, class-variance-authority, clsx, tailwind-merge, and Zod. Preserve the upstream package license files when redistributing dependencies. Lucide is ISC-licensed; class-variance-authority is Apache-2.0, tslib is 0BSD, and the other inventoried runtime dependencies are MIT-licensed. Full installed runtime license texts are retained in `public/THIRD_PARTY_LICENSES.txt` and copied into `dist` by Vite. Setup tools have their own permissive licenses listed in the inventory.

## shadcn/ui primitives

`src/components/ui/button.tsx` and `src/components/ui/dialog.tsx` adapt the official shadcn/ui button/dialog composition patterns. Registry source and repository snapshot are linked in the repository review. Styling, minimum touch sizes, and application composition are customized for NutriLens. No tracker source is copied.

MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Reviewed MPL development tools

The installed `lightningcss` build tool and `axe-core` / `@axe-core/playwright` test tools use MPL-2.0. Their actual license files and sections 3.1–3.3 were inspected. They remain unmodified development dependencies; none of their source is copied into application code or its runtime bundle. Source and notices remain available in the upstream packages: https://github.com/parcel-bundler/lightningcss and https://github.com/dequelabs/axe-core and https://github.com/dequelabs/axe-core-npm. If redistributing these tools, preserve their MPL notices and corresponding-source availability. The inventory explicitly accepts MPL only for development dependencies.

## Food data sources

No food data is bundled yet. Phase 2 will use official USDA data with release/checksum and record-level attribution. No Open Food Facts, IFCT, or mixed-license compiled catalogs have been copied.

## Original assets

The local NutriLens leaf favicon and decorative botanical SVG illustration are original application assets. System fonts are used; no font files, remote images, or stock photography are distributed.
