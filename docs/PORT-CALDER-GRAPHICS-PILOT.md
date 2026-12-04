# Port Calder graphics pilot

This is an art-only slice: Warehouse 9's street frontage, nearby harbor props, and Meena's existing character model. The town map, interaction hitboxes, clue locations, puzzle rules, and save format are unchanged.

- The Warehouse 9 façade has real jambs, mullions, shelving and cargo behind a lightweight glass pane. Its display recess is scenery, not a room to walk into. The artwork around the door, roof and sides is reused; solids are batched by material.
- Existing crates, lamps and bollards in the pilot area receive a single feathered contact shadow apiece rather than global dynamic shadows. No new assets download.
- Meena's existing GLB gets one eased greeting gesture on conversation entry. The existing walk, schedule and dialogue effects stay intact. This is not a new locomotion rig.
- Append `?townArt=classic` before the URL hash for the old presentation, or `&townArt=classic` if a query is already present. Use a separate tab and the same save/camera when comparing; this is not a saved preference.

## Review before wider rollout

Compare Warehouse 9 from the angled and behind-player cameras in Junior daylight and a rainy Detective view. Check for visible cargo, legible signage, stable glass, and unchanged interaction markers. Talk to Meena twice and confirm the gesture occurs once per conversation without covering her face. Then record a short walk and dialogue on a representative Mac or Windows laptop: town-entry time, frame time during the walk, and any visible hitch at camera turns. Headless software WebGL is useful for smoke tests, not for setting hardware performance targets.
