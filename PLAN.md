# PLAN — the structural fronts after the Gemini audit of 0.8.3 (30/11/2026). PROPOSAL: nothing below is approved; Felipe has not answered yet.

Why: Felipe's direction for 1.0 (30/11, passed on with Gemini's note): new acts and sectors, arenas larger than 800×600, large hordes on screen, "tudo lindo e liso em 3D, inclusive em máquinas mais fracas e mobile", solved at the root, with none of today's look lost. And his complaint the same day: copies and rework ("falta de visao de arquitetura e de otimizacao e de retrabalho").

Ground rules for every step: the picture does not change unless the step says so and he has seen it; each step ships on its own with `npm run done` green; where a copy is removed, a test keeps it from coming back; numbers come from the running game on a real GPU (his Mac, a phone), never from this plan. Everything here marked "est." was read from code, not measured.

Order (each front lists its steps; do them in this order unless he says otherwise):

## 0. The probe (first, blocks everything else)

- [ ] One tool that drives the dev server headless and prints: time to "Press any key"; longest frame across menu → story → journey → sector change → boss intro; `renderer.info` (calls, triangles, textures, geometries, programs) for menu and game; JS heap; the frame split sim/draw (the step loop in `src/app.js` is not timed apart today); the same at N = 1, 30, 100, 300 of mite, drone, tether (`?content=enemies/<id>&count=N&fire=1&quality=high`, count capped at 300 in `contentScene.js:36`).
- [ ] Baseline numbers from his Mac kept in the repo. `scripts/capture.mjs` only finds Playwright at the Mac's Homebrew path: the probe must run there and on a cloud machine (counts only there, software GPU).

## 1. Menu and game share one render setup (two contexts still)

- [ ] One builder for scene lights and one for the post chain in `src/modules/render3d/`, used by `sceneSetup.js` and `menu/openingScene.js`; the menu's copies deleted. The menu keeps its vignette (0.5) as a parameter. Trap: with `displayTarget` the menu's hull overlay pass must draw into the display buffer or the hull vanishes.
- [ ] The menu gains foldBloom, bloom mips, displayTarget without depth, SMAA edges in RG8 (pixel captures before/after).
- [ ] The menu reads the graphics settings and `QUALITY_PRESETS` through the path `Renderer3D.js:590-633` uses; `menu/adaptiveQuality.js` deleted, one `AutoQuality` shared so the preset found on the menu carries into play.
- [ ] Test: the menu builds no composer, lights or quality rule of its own.
- Felipe decides, seeing captures: on Medium and Low the game turns edge smoothing off and the menu always has it on. Following the setting changes the menu's picture on those two.
- Most delicate: the menu hull is drawn after the sRGB step with no tone mapping and a sky dimmed to 0.35 to make up for it; any change of colour path moves it.

## 2. The renderer stops writing into the simulation

- [ ] First a test that wraps entities so any write during a draw throws (fails today: that is its proof).
- [ ] `poseOf(entity)` over today's interpolator records; migrate list by list while the old path serves the rest: enemies (with boss views, ward links, weapon anchors, telegraphs), bullets, orbs/hearts/pickups, player and camera. Then delete `posed`, `applyPoses`, `restorePoses`.
- [ ] Fixed on the way (defects of today): beams, telegraph lines and boss sub-parts are not interpolated and drift against their host, which is; bullets, orbs and hearts have no id, so one reused from the pool in the same step slides from its previous life; `effects.setAmbientView` and `flushMuzzleFlashQueue` write sim-side state during the draw (`Renderer3D.js:857-858`).
- [ ] Only if the probe asks for it: a typed pose buffer instead of the Map.
- Not chosen: prev fields written by the sim (touches every update and pool reset; that bug class already cost a replay version).

## 3. Hordes: rigid machines drawn instanced, every effect kept

- [ ] Before any instancing: `glowBatch` (cap 256) and `rimBatch` (cap 4096 segments, about 100-200 machines' outlines) drop what passes their caps in silence today; let them grow as `rockInstances.js` does. Remove the per-frame allocations in `budgetShadows` and `update`.
- [ ] Mite first: an undrawn proxy keeps pose, decals and jolt (as rocks do, `rocks.js:249`); one InstancedMesh per kind for the body; shadows through a second InstancedMesh holding only the budgeted casters on a shadow-only layer (three tests `shadow.camera.layers`), so the budget of 24 stays; at death the enemy takes a classic view and dissolves as today.
- [ ] Glow parts as instance colour (twain, husk, weaver, anvil), then drone and tether, then the other rigid kinds; the elite ring instanced. Stay classic: leech, shade, bulwark, any Elite with affixes, bosses, Heralds.
- [ ] New instanced programs join the warm-up. Classic views pre-made per swarm kind for the death hand-off (2 today, 8-24 needed).
- Not chosen: BatchedMesh (falls to one draw per instance without WEBGL_multi_draw, unconfirmed on his phone and Safari).
- Felipe decides later, playing: at most 24 dissolves run at once, so a mass kill already cuts the oldest short; lifting that is feel tuning. Also whether each kind's pool max in the content files should rise.

## 4. The arena's size as data

- [ ] Rename first, values unchanged: three things wear `GAME_WIDTH/HEIGHT` today (362 lines, 68 files): the arena, the camera's view (`core/camera.js`, `cameraRig.js:70`), and the HUD's 800×600 screen space (`Renderer3D.worldToScreen`, `direction.js`, instrument literals).
- [ ] One arena accessor for the sim; `HALF_*` in render3d and the `fieldVeil` uniform read it.
- [ ] Camera wide/fit, spawn distance, radar scale, audio pan follow the view, not the field. An optional arena field in the replay format (old replays play while the default stays 800×600).
- [ ] Culling of what is off screen: there is none today, every entity is walked and drawn every frame. Then a dev-only `?arena=` to capture a large field.
- Felipe decides when it becomes a real arena: wrap or walls at the edges of a large field, and how far off screen enemies are born.

## 5. One WebGL context for menu and game

- [ ] The renderer exists before the opening; one canvas in a layer under the menu's HTML; one frame owner; the hull sky out of `buildSkies`; one SpaceField, Ring and rock set for both. Est. 130-180 MB less while on the menu, and everything compiled once.
- Costs to accept: the menu ↔ game cross-fade cannot show both pictures any more; the loading order changes (the opening draws today before the game's renderer exists).
- After front 1 on purpose (by then both sides run the same code) and before front 6 (so the loading pipeline is written once, for one renderer).

## 6. Scenes built and compiled on demand, no hitch

- [ ] A resident material per shared place kind and variant, so a set built late compiles nothing (verify with `renderer.info.programs`).
- [ ] `prepare(target)`: build in slices → `compileAsync` per preset variant → `initTexture` one a frame → hidden draws in chunks into a tiny target (uploads geometry, builds shadow programs) → ready. Sliced fallback where KHR_parallel_shader_compile is missing. First user: the ending's warm-up, already deferred.
- [ ] Each on-demand build in its own stream from a fixed hash of its id (`RandomService.fork(label)` depends on the parent's position).
- [ ] Then: the chosen sector's place at run start and the next one during the current; the Wake on a campaign pick, kept until the ending (the ending uses it); boss and Herald views at sector start; disposal of what is left behind.
- Known: the 150 ms freeze of the past was a quality change mid-fight needing new program variants, not a scene build; it still exists and belongs here.

Out of scope: weapon data layout (the audit's claim did not hold: one branch by weapon id in the whole code); `src/exported-assets/` (his Mac's folder, not in git); balance; anything a player would call new.
