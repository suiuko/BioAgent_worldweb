# Interactive laboratory viewer

## Source and loading

The user-supplied `20261111_lab1021_web_assets_v1.zip` was extracted locally. Its original package is preserved in `data/`; `data/README.md` and `data/scene.json` define the export conventions. All 23 entries passed `shasum -a 256 -c SHA256SUMS` in the extracted resource directory. `node scripts/check.mjs` independently rechecks those SHA256 hashes on every validation.

PlayCanvas **2.24.0**, from the official npm `playcanvas` package, is bundled in `vendor/` with its MIT license. The npm distribution SHA512 integrity was checked before vendoring. The viewer requires WebGL2 and uses no runtime CDN or additional build dependencies.

The active manifest is `data/scene-20261116.json`; its relative paths share the original `data/` root. The original `data/scene.json` and its 23 checksummed files are preserved. Background SOG and static-room GLB load first, at identity. The 15 asset groups follow with bounded concurrency. Each group applies `position_m` and `rotation_xyzw` once to a common parent of its GLB and SOG children. The data are already metric Y-up; no additional unit conversion, axis rotation, `world_from_asset`, or `web_from_source` transform is applied. The build copies both the original bundle and the versioned update without modification.

## Controls and selection

- Left drag: orbit. Right/middle drag or Shift-drag: pan. Wheel: zoom.
- Touch: one finger orbits; two fingers pan and pinch to zoom.
- Toolbar and keys `2` / `3`: the two manifest camera presets. `R`: reset to the initial operation site 2.
- Arrow keys: orbit; Shift + arrows: pan. `+` / `-`: zoom. Escape: clear selection. Focus the canvas for keyboard controls.
- A left-pointer gesture moving less than 6 CSS pixels is a click. Dragging, cancellation, and multi-pointer gestures suppress selection. Results from asynchronous GPU picking are discarded after a camera change.
- GPU picking supports GLB and SOG. Registered local `pick_bounds_y_up_m` supply a fallback if the rendered selection has no registered asset. Highlighting combines mesh emission with a wire bounds overlay, including for transparent or scanned objects.
- The directory selects equipment; “Focus on this object” centers it. It does not change asset placement.
- Hovering shows a lightweight bounds-based preview bubble with the device name, dimensions, and purpose, without changing the selected device or detailed equipment panel. Clicking pins the bubble to the selected device's projected position. Bubbles remain inside the canvas, disappear during camera dragging or when the selected object moves offscreen, and cannot intercept pointer input.

On the homepage, the viewer window is open by default. Its iframe uses native lazy loading so the browser can defer 3D resources until the section is near the viewport. Initialization does not scroll away from the hero or pause homepage videos. Full-screen mode enlarges the same viewer; closing unmounts it, and “Explore the 3D Lab” reopens it. Embedded mode hides only the standalone header and retains the camera tools and detailed equipment panel. Language messages are accepted only from the same-origin parent, with explicit `en` / `zh` validation.

The property panel shows both language names, the original asset ID, source-local X/Y/Z dimensions in meters, dimension evidence, purpose, and geometry provenance. The rack dimensions have user-confirmed STL scale. The new waste box dimensions describe the scan-fitted closed envelope; other dimensions are exported preview bounds. They are not independently measured physical dimensions.

## Browser validation — 2026-11-11

Validation uses the built `dist/` served at `/BioAgent_worldweb/`, matching a GitHub Pages project subpath. All **19/19** SOG/GLB files loaded; **15/15** asset groups were present, with zero loading errors or browser console warnings/errors during the verified session.

The following were selected by actual canvas clicks, after clearing any directory selection. Each produced the expected ID, bilingual property panel, and visible highlight:

| Equipment | Original asset ID | Observed picking |
| --- | --- | --- |
| Black tube rack | `reagent_rack_black_01` | rendered |
| Pipette | `pipette_body` | rendered |
| Six-well plate | `six_well_plate` | rendered, transparent geometry |
| Six-well plate lid | `six_well_plate_cover` | rendered, transparent geometry |
| Tube capper | `capper_01` | rendered, GLB + SOG group |
| Water bath | `waterbath_01` | rendered, GLB + SOG group |

Dragging the view retained the previously selected rack instead of selecting an object at release. Pan, zoom, preset switching, reset, and Chinese/English switching were checked. The automated checks also exercise inverse transforms, ray/bounds hits and misses, and the click/drag threshold. The other nine groups are available in the directory; individual canvas selection of those groups has not been exhaustively checked. Touch controls need a physical touch-device pass.

The standalone viewer and homepage share the language preference. A 390 × 844 responsive viewport uses the stacked mobile layout with no horizontal page overflow. The inline window and selected-device bubble also fit this viewport. This checks layout, not physical mobile GPU performance.

The subsequent inline-window update was checked for opening without top-level navigation, hover preview without changing the selected equipment, persistent click bubbles, drag/selection separation, full-screen entry/exit, closing from full screen, reopening, and live parent/iframe language synchronization. Bubble positioning is also checked at all four viewport corners for mobile, embedded desktop, and full-screen sizes.

Both operation presets were compared with `data/reference/`. The capper, rack, pipette stand, tip box, waste container, and water bath retain the reference's relative placement and orientation. Viewport aspect and camera FOV affect framing; manifest eye/target values are used unchanged.

## Remaining visual limitations

- The supplied package omits the robot seen in the two simulation reference images. This page displays the exported room and equipment; it does not recreate the missing robot or its motion.
- The plate and lid retain the export's approximate transparent materials and are pale against the bright teal table. Their selection outlines improve identification, but physically accurate plastic/refraction remains future material work.
- Room, capper, and bath scans show view-dependent softness, incomplete surfaces, and capture artifacts in close or oblique views. SOG and GLB can differ in shading where they meet.
- The background contains about 1.73 million Gaussians. Initial decode/upload and interactive performance depend on GPU capability; low-end/mobile performance has not been benchmarked. Loading errors are displayed with the failing relative resource paths.
- The page is a visual explorer; it does not run simulation physics or robot execution.

## Registered waste-box update — 2026-11-16

Source: `suiuko/BioagentNav`, branch `codex/waste-tip-box-1021`, commit `68c76bacff41d8dcbd69fbd4c9b05127e0cc6750`; files `assets/10_21/waste_tip_box/waste_container.usda` and `registration.json`. The source USD SHA256 is `652ed9d9cffeba3461c78ed4d2c95059dbffebc00b4a0ac0cd66c3ec9842489b`. Source scene and map hashes match the original web bundle.

`scripts/export-waste-box.py SOURCE.usda REGISTRATION.json` exports the five visible meshes with their source colors and roughness, excluding invisible physics colliders. It requires numpy, Pillow and usd-core only for this one-time conversion, not for the website build. The separate lid is baked open at the registered table-contact angle **227.1207586°**, with its original hinge translation. The source Z-up -> web Y-up basis change is applied once during export; the registered world pose is converted to the same basis. The viewer applies the updated parent pose exactly once.

The new GLB has 2,232 triangles and is 59,172 bytes. It replaces the old box in the active manifest under the existing `waste_container` ID. The registered closed envelope is 0.117 × 0.083 × 0.113 m; picking bounds cover the entire open body and lid. The original model and original SHA256 list remain untouched; `data/SHA256SUMS-20261116` verifies the new GLB, active manifest and versioned background SOG. All other 14 equipment groups, static-room geometry, and camera presets remain identical. The viewer is a static visual explorer; it does not simulate the lid joint.

The original background retains a scan of the former closed white box. The exporter mirrors the source installer's local appearance mask: box-local X/Y half extents plus 9 mm, and height −12 mm to closed height +14 mm. It zeroes alpha for **4,907** remaining web splats in that footprint (the source scan reports 4,925 before the original web export masks and position quantization). The versioned SOG preserves all other archive entries byte-for-byte; its lossless SH0 round trip preserves every color and every unaffected opacity byte. This removes the scan shell that otherwise obscures the new cavity and lid, while retaining the continuous modeled tabletop. No whole-room recoloring or reconstruction is performed.

Browser validation on 2026-11-16 used the built project-subpath preview: 19/19 resources loaded, no console warnings/errors. The new box was selected by an actual canvas click (`rendered` picking), with bilingual name, closed-envelope dimensions, evidence and purpose; its open lid and cavity were inspected at close range. A camera drag retained the selected ID. Both operation presets and 390 × 844 layout were checked; the bubble stays inside the mobile canvas. Existing approximate plastic and scan material limitations still apply.

## Virtual instrument exhibit

The opening view adds a temporary display bench beside the scanned worktop. Choose either original camera preset to remove the exhibit and restore the original lighting. The exhibit and its model bounds are held separately from the registered scene. Camera and display poses are for visualization only.

- Click a model, its label, or its thumbnail. Rotate the display copy, focus on it, or return to the overview. The arrows on the bench change sets. The sidebar searches all 98 entries.
- Open `scene/?lang=zh&display=biotek_405ts` to select a model, or `scene/?display=off` to open the original scene directly. Existing registered-asset deep links still open the original scene.
- The parent page sends a model ID to the same-origin viewer. Only entries in the local catalog can be loaded. Older requests are discarded after a page change.
- See the [third-party notices](../assets/instruments/CREDITS.md) for source families, per-model changes and terms.
