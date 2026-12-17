# Current data dictionary — shell release

Only preferences persist in Phase 1. There is no food, diary, recipe, goal-history, recommendation, or catalog database yet. Future entities in the primary specification remain design contracts until their authorized phase.

Storage key: `nutrilens.preferences.v1`, at the fixed `http://localhost:5173` origin. Zod validates the complete supported record. Reads are bounded to 16,384 characters; unknown versions or malformed data are preserved and block overwrites until explicit preference reset.

| Field          | Representation and meaning                                                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| schemaVersion  | Literal 1                                                                                                                                            |
| onboarded      | Boolean indicating optional setup completed or skipped                                                                                               |
| theme          | light, dark, or system                                                                                                                               |
| units          | metric or imperial; future portion-display preference                                                                                                |
| showCalories   | Boolean, default false                                                                                                                               |
| diet           | no-preference, vegetarian, or vegan; future filter preference, not an evidence assertion                                                             |
| exclusions     | Optional free text, at most 500 characters, default empty; no current food safety/filter function                                                    |
| targetsEnabled | Boolean, default false; all targets may be disabled without erasing saved values                                                                     |
| targets        | protein/carbs/fat/fiber in g and energy in kcal; positive finite optional numbers or null; input cap is a validation bound, not a recommended intake |

Targets have no automatic defaults and do not prescribe intake. Null means unset. Phase 1 target settings are not historical goal revisions; the effective-date model must precede diary comparisons in Phase 3.

Selected view date is validated `YYYY-MM-DD`, limited to 1900–2100, kept in React state and shared between Today and Diary. Date arithmetic uses local calendar components; formatting never derives a local day from UTC string slicing. No intake is inferred from date selection or an empty screen.

Storage failures retain in-memory preferences and show a visible notice. Retry is available for write failure. Reset requires confirmation and removes only this key. Cross-tab storage events update the preference provider; a form already being edited remains a local draft until saved or reopened.

See `architecture.md` for the transactional migration plan into Dexie when Phase 2 is authorized.
