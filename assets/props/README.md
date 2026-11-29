# Props

Prop art for the Case 1 town, in sets. Each file is named after the prop it shows, in kebab-case. Set 1 and the final set are in this folder; any other sets will be added the same way.

## Set 1

| File | Prop | Where it appears |
| --- | --- | --- |
| `brass-nameplate.png` | Brass nameplate reading "CRANE SHIPPING" | Crane Shipping front office |
| `camera-log-tape.png` | Harbor Security camera log tape ("PIER A - 10/14") | Harbor office |
| `cash-book-counter.png` | Cash book on a counter | Fish hall |
| `cash-envelopes-bag.png` | Cash envelopes with a black duffel bag | Cash evidence |
| `clipboard.png` | Clipboard | Work and paperwork |
| `coffee-cup.png` | Coffee cup | Lighthouse sleeve |
| `containers-and-crane.png` | Shipping containers and a crane | Dock |
| `desk-lamp.png` | Desk lamp | Detective's office |
| `dock-camera-pole.png` | Dock camera pole | Camera posts |
| `duffel-bag.png` | Olive waxed canvas duffel bag | Bag evidence |
| `evidence-bag.png` | Evidence bag holding a blue-and-white cloth, labelled HBR-417 | Evidence |
| `evidence-board.png` | Cork evidence board with red string and pinned cards | Detective's office |
| `fishing-net.png` | Fishing net | Net loft |
| `flashlight.png` | Flashlight | Night scenes |

The cash envelopes image includes a black duffel bag, and `duffel-bag.png` is a separate olive waxed one. Keep them as separate files.

These are concept images. They guide the scene build and are not loaded by the game.

## Final set

| File | Prop | Where it appears |
| --- | --- | --- |
| `folded-newspaper.png` | Folded *Harbor Gazette* headline: "Shipowner found dead at the harbor" | Lead reveal |
| `frosted-glass-door.png` | Office door with frosted glass and a gold anchor "OFFICE" sign | Office doors |
| `harbormaster-ledger.png` | Blue leather ledger titled "Harbormaster's Ledger" | Harbor office |
| `ledger-held-to-chest.png` | Low-poly figure holding the ledger to their chest | Character hold pose |
| `magnifier-lamp.png` | Brass magnifier desk lamp | Detective's office |
| `model-ship-case.png` | Model ship in a glass display case | Shipowner's office |
| `mooring-bollard.png` | Iron mooring bollard | Dock |
| `pencil.png` | Oversized yellow pencil | Desk and clue scenes |
| `rowboat.png` | Wooden rowboat with oars and rope | Boathouse |
| `safe.png` | Dark steel safe with a brass dial | Cash and evidence |
| `street-lamp.png` | Iron street lamp with a lantern and a rope | Town streets |
| `tide-chart.png` | Harbor tide chart for Greybay | Harbor office |
| `wooden-crate.png` | Wooden shipping crate with an anchor stamp | Warehouse and dock |
| `work-gloves.png` | Pair of brown leather work gloves | Dock work |

## Harbor set

Guha's harbor props, one three-quarter view each, in `harbor/`. Unlike the sets above, these are built into the 3D town:
`src/town/harbor.ts` shapes each one in low-poly 3D after its picture and paints it in its colours, and
`scripts/make-prop-art.py` cuts the few pictures they wear (the washing, the nets, the tea board).

| File | Prop | Town kind | Where it stands |
| --- | --- | --- | --- |
| `harbor/lamp-post.webp` | Iron lamp post with a rope wrap | `lamp` | Along the street; lit at night |
| `harbor/bollards.webp` | Double mooring bollard with a line | `bollard` | Along the quay edge |
| `harbor/crate-stack.webp` | Stacked crates, the top one full of fish | `crate` | By Warehouse 9 and about the street |
| `harbor/barrel-cluster.webp` | Three barrels | `barrels` | Between the shops and on the quay |
| `harbor/fish-stall.webp` | Fish stall with a blue awning | `stall` | Street, west of the start |
| `harbor/handcart.webp` | Handcart with a striped canopy | `cart` | Beside the fish stall |
| `harbor/harbor-bench.webp` | Iron and wood bench | `bench` | East and west ends of the street |
| `harbor/fishing-nets.webp` | Nets on a wall rack | `nets` | Net loft and Marine supplies side walls |
| `harbor/laundry-line.webp` | Washing line | `laundry` | Behind the street, east and west; flaps in the wind |
| `harbor/tea-stall-sign.webp` | Tea stall sandwich board | `teasign` | Outside the Tea stall |
| `harbor/seagulls.webp` | Gulls standing, calling and flying | `gulls`, `gull` | Circling the harbor; standing on bollards and the quay |
| `harbor/small-skiff.webp` | Rowing skiff | `skiff` | Moored off the quay; rocks on the swell |
| `harbor/fishing-trawler.webp` | Fishing trawler | `trawler` | Moored behind the Fish hall; its net swings |
| `harbor/cargo-boat.webp` | Cargo boat | `cargo` | Moored by the crane, and standing off the harbor |
| `harbor/harbor-crane.webp` | Harbor crane | `crane` | Quay behind the Tailor; slews and its hook sways |
| `harbor/lighthouse.webp` | The Greybay lighthouse on its rock | sea line | Off the end of the breakwater; its beam turns at night |
