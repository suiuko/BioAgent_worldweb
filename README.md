# BioAgent-world

Project website for **BioAgent-World: Interactive Digital Twins for Scalable Robot Skill Learning**.

The page presents skill-conditioned scene construction and interaction validation, state-consistent demonstration generation, real-robot transfer, and execution-driven world refinement. English and Chinese versions are available through the language switch.

## Local development

Node.js 22 or newer; no third-party build dependencies.

```sh
node scripts/check.mjs
node scripts/build.mjs
node scripts/serve.mjs --dist
# http://127.0.0.1:4173
```

The build writes a fresh `dist/` directory. GitHub Actions validates and deploys this directory to GitHub Pages on pushes to `main`. The Sites identity in `.openai/hosting.json` is preserved for the existing private preview.

## Model library

The LabDojo exhibit spans 98 catalog entries across four categories. It includes 95 instruments and robots, plus the three platform components documented in the [third-party notices](assets/instruments/CREDITS.md). Model names identify reference equipment. The exhibit has illustrative scales and positions. It is separate from the 15 registered assets, research data and reported trials.

The gallery shows 12 thumbnails per page. Filter by category or search in English or Chinese. “View on the 3D lab bench” opens the embedded scene at the selected item. The independent viewer loads one GLB and uses the local WebP preview as a fallback. The lab displays up to three external models at once. See [scene controls](scene/README.md).

The catalog records source paths, upstream digests, Git blob IDs, delivered digests and viewing angles. We exported static versions of 31 models using glTF Transform 4.5.1 and Meshoptimizer 0.25.0 to remove animation tracks or decode compressed meshes. The other 67 retain the upstream GLB bytes. Run `node scripts/check-instruments.mjs` to check coverage, delivered files, previews and notices.

### Synthetic models

The second tab presents 32 synthetic models in four collections. Each collection loads on demand. A triangle renderer displays the preview and optional collision boxes. The original GLB and static USD downloads are byte-checked against the BioagentNav export. These illustrations are independent of the registered laboratory scene and the manuscript trials.

To refresh the library from a local synthetic equipment export, run `node scripts/import-concepts.mjs /path/to/equipment-export` followed by `node scripts/check.mjs`. The importer copies only named synthetic assets. It never imports reference figures, logs or the research folder.

## Interactive laboratory

The homepage demo section displays the laboratory in an inline interactive window, open by default. Its `scene/` iframe uses native lazy loading as the visitor approaches the section; initialization does not scroll the homepage or pause its videos. The window can be expanded to full screen or closed. Closing removes the viewer frame; reopening loads a fresh view. The main page language switch also updates the open viewer. The standalone `scene/` page remains available.

PlayCanvas 2.24.0 is vendored with its MIT license; the engine and 3D assets load only when the viewer opens. All resource URLs resolve relative to `scene/data/scene-20261116.json`, including when hosted under a GitHub Pages project path. Hovering previews a device in a bubble; selecting it pins the bubble and populates the existing detailed equipment panel.

```sh
node scripts/check.mjs
node scripts/build.mjs
node scripts/serve.mjs --dist --base /BioAgent_worldweb
# http://127.0.0.1:4173/BioAgent_worldweb/scene/
```

See [scene/README.md](scene/README.md) for asset conventions, controls, verified interactions, and visual limitations.

## Content provenance

The current page is based on the user-supplied ten-page manuscript (revision received 2026-11-16) `BioAgent_World_cvpr.pdf`. It supersedes the first draft's description of the earlier offline BioagentNav implementation. The PDF itself is not distributed by this website; author affiliations, publication status, and acceptance claims are not inferred from the review template.

The project owner supplied the displayed author order: Gaojing Zhang, Changwen Chen, Zichen Luo, Yuhan Wang, Jialiang Li, and Wenzhao Lian. All six authors are affiliated with Shanghai Jiao Tong University; Gaojing Zhang is also affiliated with the University of Sussex. Wenzhao Lian is the corresponding author.

- `assets/paper-overview-20261116.webp`: Figure 1, original embedded 4096×2304 image (page 1).
- `assets/paper-workflow-20261116.webp`: Figure 2, original embedded 7680×4320 image (page 4).
- `assets/paper-simulation-executions-20261116.webp`: Figure 3, original 2916×1618 image (page 5).
- `assets/paper-real-executions-20261116.webp`: Figure 4, original 3490×1753 image (page 6).
- All four figures retain source resolution and use WebP quality 95. Source PDF SHA256: `b448faba5802993a0050a0aed786c4720898fa03cc5df28875a9aa27143e084e`.
- Table 1 contains 11 independently initialized skills, 20 trials per skill, three backbones and two data sources: 1,320 physical trials. `app.js` contains all 66 success counts. Aggregate Real / BAW / retention: π0.5 81.82% / 75.45% / 92.22%; Diffusion Policy 50.45% / 44.09% / 87.39%; LingBot-VA 78.18% / 70.91% / 90.70%. Retention uses unrounded counts, not rounded percentages, and is not end-to-end protocol success.
- Table 2: candidates 2,466 / 2,267; accepted 2,200 / 2,200; rejected 266 / 67; acceptance 89.2% / 97.0%; production 7.54 / 36.8 hours; accepted throughput 291.78 / 59.78 per hour (4.88×). Section 4.3 reports approximately 3 / 73.6 person-hours. Simulation collection uses 8 RTX 4090 GPUs; training uses 8 A100 GPUs. Wall time and human effort are kept distinct.
- Section 4.4 and Figures 3–4 describe simulation-to-real long-horizon orchestration qualitatively; no unsupported end-to-end rate or supplementary ablation result is added.
- The headline skill-library indicator uses **46+ BioAgent skill entries**, counted from the 46 `skills/atomic/**/*.atomic_skill.yaml` entries in `suiuko/bioagent` branch `cvpr/spatial-memory-bioagent`, commit `484f72086d9b9353d07ff481097d0ce22051e71b`. This library includes candidates, navigation, readiness, and observation entries; it is not a count of validated learned manipulation policies and is not added to the 11 evaluation skills, which may overlap. The visible scope note preserves the paper's 11-skill evaluation boundary.
- Headline indicators show **3+** backbones and **1,320+** real-world skill trials as requested. The reported evaluation remains exactly three backbones and 1,320 trials. Six matched training conditions means three backbones × two data sources, not six different backbones.

## User-supplied videos

- `assets/task-real.mp4`: full `task.mp4` recording on the physical robot, 1920×1080, 30 fps, approximately 4:36. H.264/AAC with faststart; original duration and audio retained.
- `assets/waterbath-simulation-20261116.mp4`: full latest `waterbath_open_box_english_corners.mp4`, 1920×1080, 24 fps, 186.5 seconds, no audio. H.264 CRF 25, capped 1.3 Mbps, faststart; 30,314,121 bytes. Simulation YouTube: https://youtu.be/82E842sck00.
- `assets/research-overview-20261116.mp4`: silent 16-second montage: latest simulation seconds 38–46, followed by real recording seconds 30–38; 1280×720 at 30 fps. Excerpts are not a synchronized trial pair.
- `assets/task-poster.jpg` and `assets/simulation-poster-20261116.jpg`: physical recording at 35 seconds and latest simulation at 45 seconds.

The original files remain outside the repository. Web encodings are below the 32 MiB per-file source hosting limit; resolution and full durations are preserved. Former demonstration and schematic placeholders have been replaced by the new recordings and manuscript figures.

The geometric favicon and site styling are original to this website. Google Fonts supplies DM Sans and Manrope, with system-font fallbacks. No reference-site institution branding or media is used.

## Synchronized lab replay

Open [the review room](https://suiuko.github.io/BioAgent_worldweb/replay/) or visit `/replay/?lang=zh` after starting the bundled server. The room uses the existing scene and three catalog models. Selection travels both ways between a station card and its 3D marker. The display bench has illustrative dimensions and poses.

The [pinned LabDojo optical recording](https://github.com/LabDojo/LabDojo/blob/11295fd80ad61cb4b5f39b84a1b80f3fba6132f5/labdojo/panel/data/public-replays/foundry_optics.json) is reduced to 12 equal windows. Each window has a simulation time, three activity flags and three completion counts. A record can overlap several windows and complete only once. Only the aggregate appears in the build. To reproduce it from the pinned input, run `python3 scripts/import-optics.py /path/to/foundry_optics.json` followed by `node scripts/check.mjs`. A change to the projection invalidates the saved review's SHA-256 binding.

The recorded BioAgent run contains three independent reviews, each reading only the windows available at its checkpoint. The simulation clock holds at W04, W08 and W12. Review time is relative to each checkpoint. Chinese messages preserve the run and English summaries are condensed for display. The last checkpoint retains the disputed reports and the follow-up after a source check. This demonstration is separate from the paper's evaluation.

The browser mode creates Web Workers on first activity and passes their reports to a comparison worker. It runs locally without an API account. In browsers with the File System Access API, select a local, append-only JSONL file to watch new summaries instead. Supply one newline-terminated object per window, numbered 1 to 12, with increasing `through` values in seconds. The arrays correspond to D1, D2 and D3 in that order. The file limit is 32 KiB. A minimal first line follows.

```json
{"window":1,"through":92.586,"counts":[9,0,0],"active":[true,false,true]}
```

The public build has no model credentials or control endpoints. A separate BioAgent loopback server can serve this build and stream new model review events to the same UI. Both the saved run and live view use the same cursor and graph reconstruction code.

## Paper walkthrough

[Follow the paper case](https://suiuko.github.io/BioAgent_worldweb/tasks/) from the lead’s assignment to the experiment notebook. The walkthrough pairs the paper’s functional roles with the 24-second skill acquisition excerpt (03:20–03:44) from the [BioAgent project film](https://suiuko.github.io/bioagentweb/). The two paths illustrate the method. In the first, the planner requests a demonstration and a validated skill enters the library. The second illustrates the next decision with that skill available. Each card passes its output to the following card. The pace control sets the reading time for each stage.

Use `?lang=zh&role=plan` to open the planner and `?lang=zh&path=reuse` for the reuse example. The BioAgent site embeds `?embed=paper&lang=en` and follows changes in the frame height. The role data and source clip intervals live in `tasks/case.mjs`.

## Interactive task lab

Open [the task lab](https://suiuko.github.io/BioAgent_worldweb/tasks/?view=lab). New requests in the static site use a constrained Chinese and English planner. Try “Open both trays, then close A” or “Inspect B only”. Each run starts with two empty, closed display trays. The coordinator creates isolated workers as needed, waits for dependent results and checks observed positions. Each reader runs four adapted LabDojo Python methods under a locally bundled MicroPython WebAssembly interpreter. No user or model text is evaluated as code. The virtual fixtures have no samples, measurement facilities, transport or hardware connections.

The published GPT-5.4 mini recording contains the actual plan, decisions, handoffs and fresh simulator responses from a separate 30-event run. Playback rebuilds the visible state from a prefix of the journal, without creating workers or calling a model. The optional local BioAgent service adds model-based planning and specialist decisions. All three views distinguish their sources. The visual motion uses an illustrative stroke and timing. This interactive example is separate from the paper's evaluation. See the [third-party notices](assets/instruments/CREDITS.md).
