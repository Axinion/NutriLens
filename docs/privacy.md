# Privacy and local storage

NutriLens runs on this computer at `http://localhost:5173`. No accounts, telemetry, cloud sync, paid API, external fonts, remote images, or AI calls. Preferences and custom/source foods now persist in IndexedDB; the old localStorage format is retained only for migration. No diary logging is implemented yet. Dietary notes and exclusions are optional and may be sensitive. They are not allergy checks or medical advice.

Use the same origin and browser profile. Browser clearing, storage eviction, private browsing, or a different profile can erase or separate saved settings. A storage error is shown visibly; the current tab can continue with session-only settings. Changing theme or saving preferences does not send data anywhere.

The localhost server must remain running even when internet is disconnected. No service worker or installable PWA exists. Package installation and repository research require network access during setup only. The bundled verified catalog is installed explicitly from localhost assets; rebuilding it from USDA requires a separate explicit download.

Recovery/export of complete user data is a Phase 7 requirement. Diary logging is not implemented. Settings can explicitly reset only preferences after confirmation; this preserves custom foods and installed catalogs.

## Phase 2 changes

Preferences, installed catalog foods, user-created label foods, favorites and recently viewed IDs now persist in IndexedDB (`nutrilens-local`). Only supported legacy preferences migrate from localStorage; malformed/future copies are preserved. Custom-food information can be sensitive, and is never sent to a service. A public code push contains source code, USDA public data and labeled test fixtures, not browser records.

Search runs in a same-origin local web worker. The content policy permits that worker while still preventing remote runtime connections. Installing bundled packs reads only `/catalog/` assets from the running localhost server. Optional persistent-storage permission can reduce eviction risk but cannot prevent explicit browser data clearing.

Browser clearing, eviction and private mode can erase custom foods and preferences. Keep original labels. Full backup/restore and diary exports are still scheduled for Phase 7; this phase makes no recovery guarantee. There is no cloud copy, account, remote lookup or auto-upload. Food quantity previews do not create diary entries. Removing a source pack preserves custom foods and the future historical snapshot table.
