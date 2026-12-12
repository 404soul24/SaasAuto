---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: []
---

# Surface brief — saasAuto redesign prototype (home + inspection)

Mode: Operate. Audience: French rental agency staff, counter and curbside, daylight, one-handed phone use. Job: see today's handovers/returns and overdue risk first; record an evidentiary état des lieux. Constraints: inspection model unchanged (8 zones, severities, remise/retour diff); content/function preserved; prototype in Next.js + Tailwind + shadcn/ui before any app-wide rollout; user approval gate on representative screens.

## Direction contract

THESIS: The agency runs on job cards moving through bays, not on a form stack. Refuses the category default of alerts-then-three-CRUD-forms in one scroll.
OWN-WORLD: Workshop job-card board — warm paper-card ground (#FAF6EE), asphalt ink-green (#1E2A24), key-tag amber (#E9A820) as the committed accent, stamp red (#B3341F) reserved for overdue/damage meaning only. Cards carry big condensed plate numerals (Oswald), tabular figures, 1px card borders, index numbers and registration crosshairs on the inspection diagram.
STORY: Staff open the app and read the board: overdue stamped first, today's remises/retours as cards in bays, vehicles out/idle as the roster. A job card opens into its état des lieux; signing ends with a recap, then client and agent sign over visible strokes or a typed name.
FIRST VIEWPORT: Left rail (brand plate, nav, danger-zone reset at foot). Main column: red-stamped overdue band on top, upcoming deadlines second, then "Aujourd'hui" bay with remise/retour job cards; fleet roster (out/idle) below. Primary action per card sits on the card.
FORM: Grounded candidate 6 of 7 (workshop job-card board); seed:61c423a132ff4045
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Raises from declined/competitive challengers: registration crosshairs + plate index numbers (design-annual, competitive); visible zone construction grid (Crouwel, competitive); single stamp-red discipline (centre-rail, declined); size-carries-hierarchy plate numerals (star atlas, declined). Character-catalog and Ikeda declined with no raise beyond finite-roster discipline.
Unresolved: license-plate world is the named pick alternate, offered at the approval gate. Server persistence undecided.
