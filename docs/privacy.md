# Privacy and local storage

NutriLens runs on this computer at `http://localhost:5173`. No accounts, telemetry, cloud sync, paid API, external fonts, remote images, or AI calls. Optional preferences are stored in this browser's localStorage; no diary or food records are stored yet. Dietary notes and exclusions are optional and may be sensitive. They are not allergy checks or medical advice.

Use the same origin and browser profile. Browser clearing, storage eviction, private browsing, or a different profile can erase or separate saved settings. A storage error is shown visibly; the current tab can continue with session-only settings. Changing theme or saving preferences does not send data anywhere.

The localhost server must remain running even when internet is disconnected. No service worker or installable PWA exists. Package installation and repository research require network access during setup only. A future verified local food catalog will also be acquired explicitly during setup.

Recovery/export of complete user data is a Phase 7 requirement. This shell is not ready for reliance on personal diary records. Settings can explicitly reset only the Phase 1 preferences after confirmation; this is not a future diary-delete operation.
