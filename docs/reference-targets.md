# Optional adult reference targets

Phase 3 bundles two nutrient references, not a complete DRI calculator: calcium and vitamin D for general adults aged 19–50 who are not pregnant/lactating or following a clinical diet. No context is inferred. Without both age-band and life-stage selection, the option cannot apply values. Other ages/stages remain unsupported; users can leave targets unset or enter their own values. The published male/female values coincide for these two nutrients in this age band, so no sex field is required.

| Nutrient  | Canonical ID / unit | RDA intake aim | Separate UL | Official tables                                                                                                  |
| --------- | ------------------- | -------------- | ----------- | ---------------------------------------------------------------------------------------------------------------- |
| Calcium   | 1087 / mg           | 1,000          | 2,500       | [NIH ODS calcium](https://ods.od.nih.gov/factsheets/Calcium-Healthprofessional/), Tables 1 and 3, 19–50 years    |
| Vitamin D | 1114 / mcg          | 15             | 100         | [NIH ODS vitamin D](https://ods.od.nih.gov/factsheets/VitaminD-HealthProfessional/), Tables 2 and 4, 19–50 years |

Reference basis: National Academies/Food and Nutrition Board calcium/vitamin D DRIs (2011), as reproduced in the linked NIH ODS tables. Reviewed December 17, 2026. Internal version `NASEM-2011-NIH-ODS-reviewed-2026-12-17`; local numeric values, units and precise table metadata are in `src/data/adult-references.json`. No runtime web lookup, IU conversion or guessed target is used. Numerical facts and attribution are retained, not copied article text.

An RDA is a reference intake aim for healthy populations, not a diagnosis or personal prescription. A UL is an upper limit, not an intake goal or assurance of safety for an individual. The table's limits concern overall intake across sources; an incomplete food diary cannot establish total exposure or nutritional status. The app does not recommend supplements or infer deficiency from a day's intake. Published vitamin D values make the source's minimal-sun-exposure assumption; this diary does not estimate sun exposure.

Users review a profile preview before saving an effective date. Referenced goals retain their source URL/version and supported context. Changing that context removes references from the pending preview until valid context is applied again. Manual edits label the changed goal as manual and clear reference metadata. Previous saved profiles remain immutable. Comparisons can be hidden entirely, calorie display is optional, partial days remain labeled, and incomplete nutrient data suppresses comparison. These comparisons are general-wellness arithmetic.
