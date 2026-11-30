# PLAN — the structural fronts after the Gemini audit of 0.8.3 (30/11/2026). APPROVED by Felipe 30/11: "aprovado, pode seguir na ordem que fizer mais sentido sob o ponto de vista de eficiencia e racionalizacao..."

Why: Felipe's direction for 1.0 (30/11, passed on with Gemini's note): new acts and sectors, arenas larger than 800×600, large hordes on screen, "tudo lindo e liso em 3D, inclusive em máquinas mais fracas e mobile", solved at the root. And his complaint the same day: copies and rework ("falta de visao de arquitetura e de otimizacao e de retrabalho").

Ground rules for every step: today's picture is not something to preserve (Felipe, 30/11: "bobagem, nao precisamos manter visuais atuais, podemos melhorar eles sempre. isso é preciosismo burro e ja prvou que gasta milhoe de tokens sem necessidade... ficar gerando antes e depois e ficar ajustando é o pior pesadelo."): choose the cleaner design even where the look shifts, never match the old picture with before/after captures, and show him one capture of the result when a player would see the change; each step ships on its own with `npm run done` green; where a copy is removed, a test keeps it from coming back; numbers come from the running game on a real GPU (his Mac, a phone), never from this plan. Everything here marked "est." was read from code, not measured.

Order: the numbers give the dependencies (2 before 3, 1 before 5, 5 before 6), not a queue: fronts whose files do not meet run side by side. First round, 30/11: the probe (0), the shared render setup (1, first step) and the field description on the sim side (4, first two steps, outside render3d).

## 0. The probe (first, blocks everything else)

- [x] One tool that drives the dev server headless and prints: time to "Press any key"; longest frame across menu → story → journey → sector change → boss intro; `renderer.info` (calls, triangles, textures, geometries, programs) for menu and game; JS heap; the frame split sim/draw (the step loop in `src/app.js` is not timed apart today); the same at N = 1, 30, 100, 300 of mite, drone, tether (`?content=enemies/<id>&count=N&fire=1&quality=high`, count capped at 300 in `contentScene.js:36`). DONE 30/11: `npm run sonda` (scripts/sonda.mjs); the journey across a sector change and a boss intro is not driven yet.
- [ ] Baseline numbers from his Mac kept in the repo. `scripts/capture.mjs` only finds Playwright at the Mac's Homebrew path: the probe must run there and on a cloud machine (counts only there, software GPU). STATE 30/11: the tools find Playwright in both places now (scripts/playwright.mjs); the baseline itself is still to be run on his Mac.

## 1. Menu and game share one render setup (two contexts still)

- [x] One builder for scene lights and one for the post chain in `src/modules/render3d/`, used by `sceneSetup.js` and `menu/openingScene.js`; the menu's copies deleted. One colour path for both: the menu takes the game's tone mapping and vignette, and the hull's sky dimmed to 0.35, which only made up for the missing tone mapping, goes. Trap: with `displayTarget` the menu's hull overlay pass must draw into the display buffer or the hull vanishes. DONE 30/11: src/modules/render3d/renderSetup.js.
- [x] The menu gains foldBloom, bloom mips, displayTarget without depth, SMAA edges in RG8.
- [x] The menu reads the graphics settings and `QUALITY_PRESETS` through the path `Renderer3D.js:590-633` uses; `menu/adaptiveQuality.js` deleted, one `AutoQuality` shared so the preset found on the menu carries into play.
- [x] Test: the menu builds no composer, lights or quality rule of its own.
- Decided here, by his rule above: the menu follows the settings whole, edge smoothing included (off on Medium and Low, as in the game). He sees the menu once at the end of the front, on High and on Low.

## 2. The renderer stops writing into the simulation

- [x] First a test that wraps entities so any write during a draw throws (fails today: that is its proof). DONE 30/11: tests/modules/render3d/drawnPoses.test.js.
- [ ] `poseOf(entity)` over today's interpolator records; migrate list by list while the old path serves the rest: enemies (with boss views, ward links, weapon anchors, telegraphs), bullets, orbs/hearts/pickups, player and camera. Then delete `posed`, `applyPoses`, `restorePoses`. STATE 30/11: enemies, bullets, enemy bullets, pickups, orbs and hearts done; LEFT: the player, the camera and the HUD readers of the ship, then the deletion.
- [ ] Fixed on the way (defects of today): beams, telegraph lines and boss sub-parts are not interpolated and drift against their host, which is; bullets, orbs and hearts have no id, so one reused from the pool in the same step slides from its previous life; `effects.setAmbientView` and `flushMuzzleFlashQueue` write sim-side state during the draw (`Renderer3D.js:857-858`). STATE 30/11: boss parts follow their host and a reused pooled shot starts where it spawned (ObjectPool `poolLife`); LEFT: beams (they start at the ship) and the two sim-side writes at `Renderer3D.js` setAmbientView/flushMuzzleFlashQueue.
- [ ] Only if the probe asks for it: a typed pose buffer instead of the Map.
- Not chosen: prev fields written by the sim (touches every update and pool reset; that bug class already cost a replay version).

## 3. Hordes: rigid machines drawn instanced, every effect kept

- [x] Before any instancing: `glowBatch` (cap 256) and `rimBatch` (cap 4096 segments, about 100-200 machines' outlines) drop what passes their caps in silence today; let them grow as `rockInstances.js` does. Remove the per-frame allocations in `budgetShadows` and `update`. DONE 30/11 (growBuffer.js). Other fixed sizes seen on the way, still there: orbs 600 and hearts 32 (fieldTokens.js), the ribbon, capsule and point batches made in sceneSetup.js, the pickup pool of 8, the content scene's count of 300.
- [ ] Mite first: an undrawn proxy keeps pose, decals and jolt (as rocks do, `rocks.js:249`); one InstancedMesh per kind for the body; shadows through a second InstancedMesh holding only the budgeted casters on a shadow-only layer (three tests `shadow.camera.layers`), so the budget of 24 stays; at death the enemy takes a classic view and dissolves as today.
- [ ] Glow parts as instance colour (twain, husk, weaver, anvil), then drone and tether, then the other rigid kinds; the elite ring instanced. Stay classic: leech, shade, bulwark, any Elite with affixes, bosses, Heralds.
- [ ] New instanced programs join the warm-up. Classic views pre-made per swarm kind for the death hand-off (2 today, 8-24 needed).
- Not chosen: BatchedMesh (falls to one draw per instance without WEBGL_multi_draw, unconfirmed on his phone and Safari).
- Felipe decides later, playing: at most 24 dissolves run at once, so a mass kill already cuts the oldest short; lifting that is feel tuning. Also whether each kind's pool max in the content files should rise.

## 4. The field as data: any size, either kind of edge

Felipe (30/11): no expansion is planned yet, "mas queremos estar prontos para quando isso acontecer, entao podemos pensar numa forma de faer isso funcionar independetemente do mapa", as Vampire Survivors does; and stages where "a nave se movimenta lirvremente dentro dos limites fisicos do mapa" beside the ones that wrap as Asteroids does. So nothing may assume a size or a kind of edge: a stage declares its field, `{ width, height, edges: 'wrap' | 'walls' }`, and 800×600 with wrap is only today's value.

- [x] Rename first, values unchanged: three things wear `GAME_WIDTH/HEIGHT` today (362 lines, 68 files): the field, the camera's view (`core/camera.js`, `cameraRig.js:70`), and the HUD's 800×600 screen space (`Renderer3D.worldToScreen`, `direction.js`, instrument literals). DONE 30/11 outside render3d (HUD_WIDTH/HUD_HEIGHT in core/viewport.js; tests/process/fieldIsData.test.js).
- [ ] One field description the sim reads (size and edge rule), carried by the sector/stage data; the player's wrap (`PlayerSystem.js:536-539`), bullets' expiry, enemy bounds (`MovementComponent` and `BaseEnemy:653` already take injectable bounds) and boss patterns ask it instead of the constants. `HALF_*` in render3d and the `fieldVeil` walls read it too. STATE 30/11: src/core/field.js, read by everything outside render3d and set at a run's start in GameSessionService.startNewRun; LEFT: render3d's `HALF_*`, the `fieldVeil` walls, and the camera, which reads the field only when it is made.
- [ ] Everything that today means "the whole field is on screen" follows the camera's view instead: spawning (born just outside the view, not at the field's edge), the camera's wide moment and fit, radar scale, audio pan around the ship.
- [ ] Culling of what is off screen: there is none today, every entity is walked and drawn every frame. With a large field and a horde this is what keeps the cost tied to the screen, not to the map.
- [ ] The replay format carries the field (old replays play: the default stays today's). A dev-only `?arena=WxH&edges=walls` to fly a large walled field before any stage uses one.
- Not designed here: what a walled stage plays like (what the walls are, how waves pace across a big map). That is game design for when he wants the stage; this front only makes it possible.

## 5. One WebGL context for menu and game

- [ ] The renderer exists before the opening; one canvas in a layer under the menu's HTML; one frame owner; the hull sky out of `buildSkies`; one SpaceField, Ring and rock set for both. Est. 130-180 MB less while on the menu, and everything compiled once.
- Changes with it: the menu ↔ game cross-fade cannot show both pictures any more (a new transition takes its place); the loading order changes (the opening draws today before the game's renderer exists).
- After front 1 on purpose (by then both sides run the same code) and before front 6 (so the loading pipeline is written once, for one renderer).

## 6. Scenes built and compiled on demand, no hitch

- [ ] A resident material per shared place kind and variant, so a set built late compiles nothing (verify with `renderer.info.programs`).
- [ ] `prepare(target)`: build in slices → `compileAsync` per preset variant → `initTexture` one a frame → hidden draws in chunks into a tiny target (uploads geometry, builds shadow programs) → ready. Sliced fallback where KHR_parallel_shader_compile is missing. First user: the ending's warm-up, already deferred.
- [ ] Each on-demand build in its own stream from a fixed hash of its id (`RandomService.fork(label)` depends on the parent's position).
- [ ] Then: the chosen sector's place at run start and the next one during the current; the Wake on a campaign pick, kept until the ending (the ending uses it); boss and Herald views at sector start; disposal of what is left behind.
- Known: the 150 ms freeze of the past was a quality change mid-fight needing new program variants, not a scene build; it still exists and belongs here.

Out of scope: weapon data layout (the audit's claim did not hold: one branch by weapon id in the whole code); `src/exported-assets/` (his Mac's folder, not in git); balance; anything a player would call new.
