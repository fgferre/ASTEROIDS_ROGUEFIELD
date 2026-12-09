// src/data/changelog.js
//
// What changed in each published version of the game, newest first, in the
// player's words (what you notice playing, with the names the game shows). The
// in-game changelog reads RELEASES; the version in the menu corner is
// package.json's, and RELEASES[0].version must be that same number.
//
// Numbers while in beta: 0.MIDDLE.LAST. Every publication changes the number.
// MIDDLE goes up (LAST back to 0) when the player gets something new to see or
// do: content, a screen, a mechanic, a new look. Only LAST goes up for fixes and
// tuning. 1.0.0 only when Felipe says so.
//
// NEXT collects the lines for the coming publication; the game never shows it.
// One item per line, a line per change, added when the work is done. A line
// still waiting for Felipe's word ends with `// not confirmed`. A branch that
// changes the game must add something here (tests/process/changelogLine.test.js
// fails otherwise): a line in new, improved or fixed, or, when a player notices
// nothing, a sentence in `unseen` saying what changed and why nobody sees it.
// `unseen` never shows in the game; it goes with the list to Felipe when asking
// to publish. At publication NEXT becomes the new first entry of RELEASES, with
// its number and date, its `unseen` goes to src/data/changelogUnseen.js under
// that number (the game ships RELEASES to every player, never those
// sentences), and NEXT is left empty.

export const NEXT = {
  new: [
    'The Hangar sells a permanent part that gives one more retry per run.', // not confirmed
  ],
  improved: [
    "The Wake and the Ring have new voices, recorded line by line and chosen by ear, each with its own radio sound, and the five lines of the revelation that had no voice now have one. Thirteen lines of the story and the journeys changed a few words to match what is said. The opening's pictures stay a little longer on screen (29 seconds in all, from 25) so that each line ends before its cut.", // not confirmed
    "The menu and the Hangar are now drawn exactly the way the game is, by the same code: the same colours and contrast, the game's fine grain and soft dark corners, rocks that catch the sky's light, and a ship in the Hangar lit as in play, its engine glowing.", // not confirmed
    'The menu now follows your graphics settings, as the game does: Quality, Post-Processing, Bloom, Bloom Intensity and Antialiasing change the menu too, and the automatic quality watches the menu as well, so a slow machine is no longer made to draw the title screen at full cost. What it settles on in the menu carries into the run.', // not confirmed
    "The ten sectors' places under the arena are lit now: each one's lamps, embers, crystals and vents throw light on the structures around them, and the structures shade one another, where every surface used to carry one flat tone. The place stays background: under the arena it darkens and calms, so the ship, the rocks and the arena's border stay the easiest things to see.",
    "The same ten places have surfaces now. The built ones wear worn plating: seams, hatches, pipe runs, faded paint, and wear gathered along the edges; the rock ones wear layered, fractured stone; and every loose rock in them is the game's own rock shape.", // not confirmed
    'The signal of the opening story is a star now: a small white core with long thin spikes, wavering on the same pulse and sound as before, with a lens streak and faint ghosts that travel as the camera pans a few degrees.',
    "The rocks of the opening story are the game's own asteroids, craters and all, composed for each shot: one large in the foreground, a few in the middle distance, small silhouettes far off. The story's first shot has a faint lens on its sun.",
    "The loose rocks far below the arena are the game's rock shape, in seven different shapes spread over more depths, where they were one regular many-sided die repeated, and they fade into the place's haze with distance, the deeper ones more: soft lumps that sit in the scene, where they were black cut-outs on top of it.",
    "The Prime Gate's rim beam is built in sections now, with collars, trim plates and a pipe run along it, where it was one plain bar.",
    'On the Low quality setting the rocks of the opening story keep their craters and their relief, where they turned into smooth lumps.', // not confirmed
    'In the ending, the rocks around the freighter at home turn slowly, where they stood still.',
    'The cradle the freighter lies in at the end of the story is built structure now: a plated bed, girders with collars, rails and a faded hazard band, where it was plain boxes the dusk painted flat blue.',
    "In that same last image, the Crucible's arcs around the freighter read as dark, warm structure, where the haze filled them with flat blue.",
    'On the journey between sectors the Ring passes close to the camera, and it wears worn plating now: fine panels up close and larger hull plates a little farther off, where it was plain light-grey boxes.',
    "The menu screens fit the screen: on a screen bigger than a laptop's (Full HD, 1440p, 4K, ultrawide) the title screen, the menu, the Hangar, Settings, Codex & Log and the pilots are drawn larger, in the same proportions as on a laptop, where they used to keep one size and huddle in a corner (on a 4K screen, a small corner of it).", // not confirmed
    "In the story's launch and on every journey between sectors the ship's engine is the game's own engine now, heard from the camera: loud when the jet is big and close, loudest as the ship passes in front of the camera, with the pitch falling as it goes by, quiet when it coasts, and silent through a jump's white flash. One steady rumble used to play through most of the journey, and the pass in front of the camera had no engine sound.",
    "Playing by touch, a gear in the top-left corner opens Settings while the cards or the ending's choice are on screen. A keyboard had F10 and a controller had View for this; a phone or a tablet had no way in.", // not confirmed
    "When a sector's boss falls, its chest, its tokens and the hearts on the field fly to the ship along with the experience, and the victory screen waits for them: none of the spoils is left behind.", // not confirmed
    'Going on to the next sector, the ship keeps the hull and the retries it had left, where both came back whole. A new run from the map still starts whole, with one retry.', // not confirmed
    "Once a sector's last boss falls, no more rocks drift in and Overclocked Core stops draining the hull while the spoils fly to the ship, so that loss no longer travels to the next sector; in Descent and the Daily Field both come back when you keep playing.", // not confirmed
    'Controller: the strafe is one thing now, in both flights: LB slides the ship left and RB slides it right, each on its own. The left stick no longer slides the ship sideways, and the dash moved from RB to RT. With the Flight Computer, LB and RB (and Z and C on the keys) slide the ship even while you steer: the nose holds and the steering waits until you let go. If you played with a controller before, your saved buttons move to this layout, except the ones you had changed yourself.', // not confirmed
    "The bosses' attacks that fired in silence have sounds now: the big bosses' fans, volleys and rings, the Interdictor's locking beams, the Kiln Engine's slag, the Quarry Maw's rock salvos, the Gatekeeper's dash, the Sovereign's split, and a warning before each boss's big move.", // not confirmed
    'Every boss presses harder as its fight goes on: its last stage comes twice as fast as its first and costs the hull about twice as much a minute, the stages between in even steps, and each stage keeps the attacks of the one before and adds one. The last stage lasts at least as long as the first, where some bosses melted in their last seconds.', // not confirmed
    "No single hit of a boss takes more than a fifth of the hull: one touch of the Interdictor's cage or beam took close to a third.", // not confirmed
    "Some bosses fight differently in places: Prime's last stage charges instead of firing volleys, and it calls its minions half as often; the Foundry Mother keeps to the middle of the field, its arms reach farther and, late in the fight, swing back, in small hits instead of one big one; the Interdictor's last stage fires four wider beams; Warden Null folds its plates in while it charges, where it dragged them through the ship; the Sovereign's wall rests a moment after it hits, where it could pin the ship and hit it again and again; and the Quarry Maw opens with five faster rocks instead of three.", // not confirmed
    "The bosses' pace rises along the campaign, a step with each sector and a breath at the start of each chapter, and each boss's hits were weighed again: the bosses in the middle of the campaign no longer cost the hull almost nothing, and each fight costs a little more than the one before.", // not confirmed
    'A boss aims at where the ship is in its first stage, and more and more at where it is going as the fight goes on: circling at a steady speed no longer dodges a late stage.', // not confirmed
    "A boss notices a pilot who keeps far away: after five seconds at the far edges, Warden Null turns its rings so a shot flies at the ship and the Foundry Mother's arms reach as far as the ship is, where staying far was safe.", // not confirmed
    "The Quarry Maw's rocks fly where they are aimed: they were spat from one point and knocked each other off their lines.", // not confirmed
    'The boss bar marks where each boss changes stage, where it marked the same places for every boss.', // not confirmed
    "The Herald of Dust's wall of rocks makes a sound as it rises, where it rose in silence: the Herald's own arrival sound, heard where the wall stands.", // not confirmed
  ],
  fixed: [
    'The credits name every tool behind the sounds and the voices: Stable Audio, which made 25 of the sound effects, was missing, and so was the tool that recorded the new voices.', // not confirmed
    "The Sovereign's warnings (the wall, the lanes, the cone and the split line) were drawn only in the first fight against it: in a second fight without reloading the page, after a retry for instance, its attacks came with nothing on screen. They are drawn in every fight now.", // not confirmed
    'After the browser loses its 3D picture and gets it back in the middle of a fight (a phone locked and unlocked, a laptop waking up), the game prepares again, in the background, what its loading had prepared, where the next boss, Elite or explosion used to be prepared on the spot the first time it showed.', // not confirmed
    'The freighter of the opening story keeps its reflections after the browser loses its 3D picture and gets it back (after the computer sleeps, for instance): it used to turn dull and dark until the page was loaded again.', // not confirmed
    'With more than eight pickups of one kind on the field at once, the ninth and later ones were there but not drawn. All of them are drawn now.', // not confirmed
    'The same with chests: a fifth chest waiting on the field, with its beam and its halo, was not drawn. Every chest is drawn now.', // not confirmed
    'When a great many things broke at once, the pieces of the latest kill were the ones left out. The newest pieces now take the place of the oldest.', // not confirmed
    'About two seconds after the ship is destroyed, when the last of its burning pieces is gone, the game froze for one frame (about 60 ms on a fast computer, longer on a slow one). It no longer does.', // not confirmed
    "When the Ring wakes, at a win in the Crucible or in Warden's Reach and in the story's ending, large flat lilac slabs used to lie across the arena and over the star. They are gone: the waking is the Ring's own light now.", // not confirmed
    "On a small phone held sideways, the Flight deck's Launch button was cut off below the screen and the Destination's rows slid under Next. A menu screen taller than the screen now scrolls, so every button can be reached.", // not confirmed
    'On a small phone, the chapter names of the sector map were drawn over one another. A name too long for its column is cut short now.', // not confirmed
    'On a phone held sideways, Settings squeezed its list of sections into a strip that showed one of them. The sections are a column on the left again.', // not confirmed
    'On a tablet, a narrow window or a square one, the 3D ship of the Destination and the Flight deck was drawn over the chapters and the panel. It now shows only in the free space beside them, and not at all where there is none.', // not confirmed
    'The pilot buttons (Continue, Delete, New pilot) are tall enough for a thumb on a phone and a tablet.', // not confirmed
    'On a phone, with all three Pressures open, the difficulty buttons cut their names ("Pressure" without its number). The number goes to a second line now.', // not confirmed
    "On a phone, the Hangar's welcome line covered the hull's picture on a first visit. It has a line of its own above the panel now.", // not confirmed
    "The menu's smallest letters (labels such as Hull and Difficulty, the steps, the sector map's endings) went from 9 or 10 pixels to 11.", // not confirmed
    "The first time Quality went to Medium or Low in the middle of a fight (by hand or by the automatic setting), the game built a graphics program for the picture's last step on the spot: a frame of 8 to 15 ms on a fast computer, 100 ms once when the browser had nothing cached. That program is now built while the game loads. Measured on the Mac: one program built at the step in every run before, none after.", // not confirmed
    'On a slow computer, the scenery of the next sector was assembled in one go in the middle of the fight: a single pause of 68 ms with the processor slowed six times, 46 ms at four times. It is now assembled a little each frame: its longest piece went to 10 ms and 6 ms, and the scenery comes out exactly the same. Frames over 33 ms in that stretch of the fight did not change in number (other work causes most of them).', // not confirmed
    'On an iPhone or an iPad the game stayed silent from the first screen to the last, every time it was opened: the sound was never switched on at the first touch, and nothing switched it on later. It is switched on at that first touch now and woken at every touch after it, also when the game comes back from the background.',
    'A long campaign no longer piles up memory as it goes: every journey between sectors kept the places it flew past in memory after they were taken down, about 4 MB a journey (39 MB by the tenth sector, more with every sector after). They are let go now. Measured in the running game; nothing on screen changes.', // not confirmed
    "After the ship is lost, nothing new arrives under the last transmission and the game-over screen: no next layer and no layer title cutting the last words (which then were spoken a second time), and none of the layer's own machines, swarms, rocks or field events still to come. What is already on the field goes on until the game-over screen opens: its enemies keep drifting and a field event already running keeps counting down; once that screen is up the whole field stands still, as it always has. A Retry picks up the layer where the ship was lost.", // not confirmed
    'A transmission interrupted by a banner carries on from where it stopped instead of being spoken again from the start: the voice picks up where it was cut and the text where it was typed. A line interrupted that way is dropped, not resumed, when a Retry starts or the skip key is pressed.', // not confirmed
    "A run with a second Retry (the Hangar's extra Retry) sent the ship back to its first loss, undoing everything fought since: a boss healed and back in its first stage, the layer's clock wound back. Each Retry now picks up at the loss it answers.", // not confirmed
    'Controller: the first tip, how to fly, stayed on screen while you flew with the sticks and left only on the D-pad, so the dash and slide tips never came. Flying with the sticks now completes it.', // not confirmed
  ],
  unseen: [
    "The opening story's freighter kept its 4096-pixel shadow, about 128 MB of graphics memory, for the whole session after the story was over. It is let go when the story ends and drawn again at a later launch that tells the story, in the moment the launch already holds the screen, so no frame of the story or the menu pays for it. Measured in the running game; nothing on screen changes.", // not confirmed
    'Constants and helpers that only their own file uses (115 names in some 60 files) no longer carry an export they did not need, so the list of what each file offers shows what other files really use. Nothing the game does changed.',
    "The playtest bot pilot (three files, used only by the tests) moved out of the game's start-up folder into tests/playtest/pilot/: nothing the game loads changed, and nobody sees a difference.",
    "The Interdictor's fences count their time in turns of 1000 seconds, as the shield does: after a very long session their crackle could band on a phone's graphics chip. Not seen happening; the fences look the same.",
    'With Chromatic Aberration off, the blur of a hard hit reads the picture once a sample, not three times: the same picture value for value, a little less work for the graphics chip in those instants.',
    "The baked surface maps of rocks, hulls and plates keep their shadowing and their roughness in one texture, not two: about 2 MB less graphics memory and a third fewer texture reads on every rock's pixels. Rendered before and after on the three kinds of surface: not one pixel differs.",
    "The menu's own 3D picture stopped paying for three things nobody sees. It no longer asks the browser for a multisampled canvas (its last pass already smooths the edges, so the extra samples only held memory). While a run is on, it gives back the four baked nebula maps it kept (about 29 MB of graphics memory); they bake again when the menu returns. And it no longer builds the ten sectors' places, which the opening never shows. The menu's three shots, frozen and rendered before and after: not one pixel differs. The game does the same with the middle nebula's maps when Quality falls to Low after starting higher.",
    "The dust clouds' shape atlas is one byte a texel, not four: it only ever carried one value.",
    "The menu's rocks take their surface relief from the game's own bake: the menu used to bake a second set with a seed of its own, for no reason anyone wrote down. Same rocks, same shapes and places; only where the small craters and creases fall on them changed (shown to Felipe side by side, 30/11). One bake less at loading.",
    "The simulation no longer assumes the arena is 800 by 600 and wraps around: outside the 3D drawing, every reader asks one description of the field (its size and its kind of edge), and the HUD's screen size and the camera's view have names of their own. Every value is today's, so nothing plays differently: the reference matches come out byte for byte the same. It is the first step toward stages of any size, with walls or wrapping.",
    "The menu had its own hand-made copies of the game's renderer settings, lights, reflection sky and post-processing chain, and five of the game's optimizations had never reached them. Both now build all of it from one file, and a check fails if a second copy appears anywhere.",
    "The enemies' glows and outlines were drawn from buffers of a fixed size that dropped, without a word, whatever passed it (256 glows; the outlines of roughly 100 to 200 machines). No fight reaches that today; a horde would. Both now grow when full, the way the rocks' already did, by one shared piece of code, and the enemy loop no longer creates throwaway objects every frame. Tested with 1,000 machines: every glow and outline is there, and the same 24 nearest still cast shadows.",
    "A measuring tool for the people who build the game, npm run sonda: loading time, the menu's and a run's frames, memory, and what 1, 30, 100 and 300 enemies cost, the simulation and the drawing timed apart. The game itself only gained two dev-only readings, absent from the published build.",
    "Enemies are now drawn from a pose the drawing reads, where before each frame overwrote their position inside the simulation and put it back afterwards. A check wraps the enemies so that any write during a draw fails. On the way, parts that belong to a boss (the Choir's cores, the Null's plates, the Prism Crown's mirrors, casings stuck in a hull) stopped sliding a hair against the body they sit on. Shots, pickups, orbs, hearts and the ship still go the old way; they are next.",
    'Shots, enemy shots, pickups, orbs and hearts followed the enemies: drawn from a pose that is read, never written into the simulation. Only the ship is still written while a frame is drawn. A shot or an orb taken back from the pool and used again within the same step used to be drawn sliding in from where its earlier life ended, when the two places were close; each now starts where it was born.',
    "The ship was the last body still overwritten while a frame is drawn; it is read now like the rest, and the code that wrote poses into the simulation and put them back is deleted. A check seals every list at once behind a guard that fails on any write during a draw. Beams, blades, the aura and pulses now leave from where the ship is drawn, so they no longer trail it by a fraction of a step. Muzzle flashes were added to the simulation's particles from inside the draw, so their timing depended on the screen's frame rate; they are added after each simulation step now.",
    'Mites, the swarm enemy, are drawn in one go: every plain mite on screen costs the graphics chip one draw, where each used to cost its own (and one more for its shadow). Counted in the running game: 300 mites take the same 53 draws as one mite; 300 drones, still drawn one by one, take 376. Each mite keeps its outline, its eyes, its jolt when hit, its shadow (the same 24 nearest) and its burning away when it dies. Elite mites are still drawn the old way.',
    "Every rigid machine now follows the mite: drone, Tether, twain, husk, weaver, anvil, ram, hunter, surveyor, sower, aegis, caster and bulwark are drawn in one go per kind, a plain Elite too, with its gold and its ring. Counted in the running game, 300 drones take 55 draws where they took 376, and 300 Tethers 53 where they took 375. Each machine's own glow, its pulse and its dimming as it dies are carried per machine. Still drawn one by one: the leech, the shade, an Elite that carries an affix, and every boss and Herald.",
    'The last fixed sizes in the way of a horde are gone from the drawing: orbs (600), hearts (32) and the shared batches of sparks, trails and capsules now grow when full, by the same piece of code as the rest, where they dropped what did not fit. A frame that fits creates nothing, and in a development build a batch says so the first time it grows. Tested far past the old sizes.',
    "The simulation can now run a field of any size closed by walls, beside the one that wraps around. In a walled field the ship stops at a wall and slides along it, rocks bounce off, machines are held inside, shots end at the wall, and orbs, hearts and pickups stay in. A recording remembers its field. No stage uses any of this: today's field is untouched (the reference matches come out the same), and only a development address opens a large walled field to fly in. Where enemies are born in a large field, and what the bosses do in one, are not decided.",
    "The drawing side of the same: the 3D picture, the camera and the stereo pan no longer assume the field is 800 by 600 and wholly on screen. Field positions become scene positions in one place, read live; the field's border and walls follow its size; the camera keeps what one screen shows apart from the field it is held inside, so in a large field it follows the ship and its widest moment still shows one screen's worth, not the whole map as a speck. The two fixed constants are deleted and a check forbids them everywhere. With today's field every camera value is what it was. Seen once through the development address: a 1600 by 1200 walled field, the wall drawn, the ship followed.",
    "What the camera does not show is no longer prepared and drawn each frame: shots, orbs, hearts, pickups, rocks, debris, blasts, sparks and machines outside the view are skipped, with room left for a shadow, a glow or a trail that reaches into the picture. On today's field, with the ship in the middle, nothing is skipped; near an edge, only what was out of the picture anyway. In a field three times as wide, a horde far from the ship costs the graphics chip nothing: counted, 300 distant drones went from about 295,000 triangles to 5,500. Bosses, Heralds, beams and warning lines are never skipped.",
    'The menu had a quality rule of its own (it only ever switched its bloom off) and set its sharpness once, at full screen density, whatever the settings said. That code is gone: the menu applies the preset and the settings through the same lines the game does, and a check fails if it grows a rule of its own again.',
    "The game now has one 3D picture, not two. The menu used to run a second graphics context of its own, with its own canvas and its own drawing loop, beside the game's: everything was compiled twice and held in memory twice. The menu's scene is now a stage drawn by the game's renderer, on the game's canvas, through the game's post-processing, by the game's loop. Checked in the running game from loading to the menu, the Hangar, a run and back: one context throughout. Going from the menu into a run, the menu now fades over the picture that changes underneath, where two pictures used to cross-fade.",
    "The menu's scene is now a stage of the game's own world: one nebula and stars, one Ring, one set of rocks, one set of lights and one biome look serve the menu and a run, where the menu kept a second copy of each. The menu's thrown rocks are the game's rocks, drawn, cracked and broken by the game's code. Entering the menu hides what belongs to a run (the field's border, the sector's place, the run's bodies) and leaving it gives everything back; checked in the running game through menu, Hangar, a run, the menu again and a second run, which looks like the first. Loading is not longer for it.",
    "The ten sectors' places are no longer all built while the game loads and kept for the whole visit. Loading builds the one the first launch needs; picking another sector in the menu gets its place ready in the background, a little each frame; during a sector the next one's is made ready; a place nothing shows any more is given back. A new mechanism does the getting ready without a visible pause: it builds in small steps, compiles without blocking, sends one texture a frame and draws a few pieces a frame out of sight. Measured in the running game: no more programs compiled during the story, a journey, an arrival or a boss's entrance than before, and about a seventh fewer shapes held in memory on the menu.",
    "The loading screen no longer makes every enemy, boss and Herald ready before the menu shows. It makes ready what the launch the menu offers shows before its first fight (that sector's enemies and bosses, and the story when that launch tells it); the rest is made ready on the menu's frames, a little each frame, what a picked sector needs first, and a launch finishes at once whatever its own first sector still lacks. A browser that cannot compile in the background (Firefox) still makes everything ready while loading, as before, so a launch never waits there. Nothing looks different: the gain is a loading time that stops growing with every new chapter, and it has to be measured on a real machine.",
    "Picking a mode tab on the menu (Descent, Daily Field, Boss Rush) now puts what that mode's launch shows first among the things made ready in the background, as picking a sector already did; and each layer of a run, as it starts, makes sure the enemies and bosses of the rest of its chapter are ready, for a long run that reaches a chapter the background work had not got to. The first Warden's shadow no longer costs a program built at its entrance: the background work was building the shadow programs for a set of lights no frame draws with.",
    "Four defects of this unpublished work, found by an outside reading of it (Gemini, 30/11) and each proved in the code before it was fixed. On a machine that compiles in the background, flying to the Crucible before the story was built crashed the ending's preparation: the story is now built first. The background preparation started a second set of programs on top of the first and took the heavy ones for ready while the driver still built them, so the next step froze the frame it exists to protect: it now waits for one set before starting the next, the one in use last, and a failed compile no longer holds the queue. A damage flash or a boss's border lit when a run was left stayed lit over the menu, which now shares the game's canvas: both go out when the menu comes on. And a place's dimming under the arena was drawn for an 800×600 field whatever the field's size: it follows the field.",
    "Two more defects of this unpublished work, found on a real machine (the local coordinator's test on Felipe's Mac, 01/12). The opening story had lost the Ring: a black curved strip under the freighter and no broken arc on the horizon. The story posed the Ring while the menu's stage was still on, and the menu, leaving one frame later, put the Ring back as it had found it; the menu now hands the world back before any scene (story, journey, ending) borrows from it. And opening an ending scene by its dev address threw in dev: fixed.",
    "The same test on the Mac showed a run sometimes building programs in the middle of play, with one frame of 64 to 96 ms. Two causes were found and fixed, with the background compiling faked on the cloud machine: the Interdictor's field was left visible while it was still being prepared, so a frame drew it, and built its three programs, before the preparation had; and a preparation step left the scene's lights counted as in a preset without shadows, so the next frame built a shadow program again. Whether these are all of the Mac's seven to nine is not proven: the probe now also prints the preparation's longest single step, with what was being prepared, for a real machine to say.",
    'A place shown before its light is baked (a sector picked and launched at once) no longer waits behind the whole set of the sector after it: its bake goes ahead of the sets still being made. It used to stand plain, without its light, for 9 to 13 seconds. On a slow machine, a bake the screen has waited for more than 10 seconds gets a turn of its own on every frame, growing from 3 to 14 ms: with the processor slowed six times, a set that never finished in 60 seconds finishes in 27 to 29. Not run on a real phone.',
    "The capture tool waits for a place's light before it shoots, so a frame of a sector is never the plain set.",
    "While the opening story plays, the broken Ring stands in the dusk's haze of the story's own and is kept visible, and the field's haze and pose are put back when it ends: at the field's depth the field's near-black haze drew it as a dark band, and in Debris Wake the field hides it.",
    "The ending's views of the freighter at home leave out the 11 of the opening's 24 rocks they would see against her hull (one sat against her stern, one peeked from behind her): the opening's own shots keep all 24 where Felipe approved them.",
    "The Ring borrows the places' own plating bake for its close-up surface, and makes sure of it while the game loads (50 to 60 ms under the loading screen). A place leaving at arrival used to throw those two maps away with its own, and the Ring sent them to the graphics card again in the same frame: 35 ms with the processor slowed six times, nothing visible on a fast machine. A map the Ring wears is kept now.",
    "Plating was tried on the far Ring too (the opening, the ending, the matches' backdrop) and left out: there the Ring is a band a few pixels thick, nothing got better, and in one match the plates drew faint lines that made the backdrop busier.",
    "Recorded runs made before this version are refused, with the game's own notice: a win now gathers its spoils and the Hangar setup holds the retry part, so an older recording would no longer play back the same.",
    "The places' stone (Crystal Choir, Dense Core, Warden's Reach) is now kept for the whole visit as the plating already was, decided where both are baked: a stone place leaving used to throw away the two stone maps the next place still wore (Crystal Choir at the arrival in Dense Core), to be sent to the graphics card again at their next draw. Measured on the Mac on that journey, three runs each: both maps freed at the arrival before, none after; no new upload was seen within 40 seconds of the arrival before the change, so its frame cost was not measured (16.8 ms the worst frame around the arrival either way).",
    "The story's freighter is now built in small steps: its container paints a few rows at a time like its hull plating, each part of its hull, the merge of its plating into one mesh, its lights, the signal's star and the rocks each in steps of their own, the same freighter and star byte for byte. It is built under the loading screen, which gives it about 50 ms at a time. Measured on the Mac, every run: the longest single step went from 48.8, 49.1, 55.4 and 49.4 ms to 11.7, 11.9 and 11.9 ms, and the longest stretch the game reports for it from 96.7, 97.8, 56.6 and 98.7 ms to 56.4, 57.9 and 57.3 ms.",
    "Above 1440×900, where the menu screens are zoomed, a browser that reports their boxes before the zoom (an older Safari, from before the standard's zoom) would have drawn the menu's 3D hull small and toward the top left, and the Hangar's picture small and blurred. The box the hull is framed into is now read right whichever way the browser reports it. Proved by a test and by imitating such a browser in Chrome, where the hull now lands on its stage; not tried on a real older Safari. Current browsers and phones draw exactly as before.",
    "Adding a weapon is safer for the cards. The Auto Turret no longer names the two weapons it does nothing for: it says it needs a weapon that aims, and a weapon aims unless all it fires strikes round the ship (the Furnace Corona and the Shard Halo, as before). And every card worded per weapon now says, for every weapon, either its own wording or that the weapon reads the card's usual text; a check fails, naming the card and the weapon, when a new weapon has neither. Every card's text with every weapon, and where the Auto Turret is left out, compared before and after: the same, byte for byte.",
    "The Crucible's arcs sink into the star's dusk during the last image through a small option of the places' own kit, where the Crucible used to reach into the kit's shaders from outside to swap two of its values, a link that would have broken without a word if the kit changed. Same programs, same values: the last image (both endings) and the Crucible in play, captured on a fixed clock before and after, differ by no more than two captures of the same code do (at most 1 of 255 on a few hundred pixels of the last image, none in play).",
    "Adding a sector touches fewer files. Its recorded music is now named in the sector's own file, where a separate list repeated every sector; where its place stands on the journeys' Ring and what the camera frames there now sit with the rest of that place's description, where two more lists repeated every place. A check fails, naming the sector and what it lacks, when a sector has no music or its place has no position or marks. What every sector plays and where every journey flies, compared before and after: the same, value for value.",
    'Housekeeping with no change to the game: the shared constants file no longer re-exports four other constants files, so each file imports a constant from the file that declares it, and five exports nobody used (a vector normalize helper, four pool aliases) are deleted. The simulation record is byte for byte the same.',
    "A boss's attacks and warnings can no longer ship in silence unnoticed. Each boss's and Herald's own file now says what every attack and warning it makes sounds like, or that it is silent and why, and its code announces each one through a single door that stops the game in development, and fails the tests, when a move has neither; a check fights every boss through each of its stages and fails on a move announced but not declared, or declared but never made, and another fails on a boss file that sends an attack by hand. The sound table keyed on the shapes of the events, which a new attack slipped past, is gone. Every boss's every attack and warning, fought headless through each stage, was compared before and after: the same sound, at the same moment, at the same place in the stereo, 2,670 of 2,670.",
  ],
};

export const RELEASES = [
  {
    version: '0.8.3',
    date: '2026-11-29',
    new: [],
    improved: [
      'The main menu is now three calm screens: the first has Quick Launch, which flies your last choice again in one press, remembers where each pilot last flew and, after a sector won, offers the next one; Play leads to the mode and the sector, then to the ship, the difficulty, the Seal and the Flight School card, chosen right there before Launch. The Wake Log is read in Codex & Log, and every screen of the menu fits a phone held sideways.',
      'The 3D library the game downloads on a first visit is about a fifth smaller: the game now brings only the parts it uses.',
      "Opening Settings during a story scene now pauses the scene, its picture, its lines and its voices, and it goes on from the same moment when you close Settings; the end credits stop rolling too. On the keyboard, F10 now opens Settings during a scene, as everywhere else, and the pad's View button now does so during the ending's two scenes too, where the choice or the credits that follow wait under Settings until you close it.",
      "The game no longer needs Google's servers to show its letters: it brings its own fonts, so they show even where Google is slow or blocked, and they look the same.",
      'The opening reaches "Press any key" about half a second sooner, and its loading no longer freezes for a second at a time: the longest pause is now about a fifth as long. The same smoothness the first time each enemy shows up and when you change Quality.',
    ],
    fixed: [
      'The same seed now gives the same run however many runs you played before in that visit: the enemies that first appear later in a run no longer depend on what an earlier run met, so a Daily Field is the same field for everyone.',
      'A ship destroyed in the instant between gaining a level and its card screen no longer comes back from a Retry without that card: the choice is dealt as soon as the fight resumes, and two levels gained at once deal their two cards.',
      'If the game cannot build its opening or its 3D picture, or one of its files does not download, it now says "The game could not start. Reload the page to try again." instead of staying on the loading screen for good, starting a run on a black screen with only the HUD alive, or (when its preparation failed partway) starting runs with stray enemy models and the Ring drawn across the field.',
      'On a browser slow to wake the sound, the first tap could set the sound up twice, and from then on music and effects ignored the volume sliders and Mute All until the page was reloaded; the sound is now set up once, however the first touches arrive.',
      'If the same pilot is changed in another tab during a run, the game now pauses at once and says "This pilot was changed in another tab. This run will not be saved here.", with "Keep playing, unsaved" or "Back to start"; the pause screen and the end screen keep saying "Not saved", the end screen claims no Salvage, new best or sector opened, the Salvage sound stays silent, and Retry, New mission and Next Sector are replaced by "Back to start", so no new run starts in that tab.',
      'With Post-Processing switched off in Settings → Graphics, the game keeps the resolution of the quality you chose and the same colours as with the effects on, only without the glow, the smoothing and the impact pulse; before, it drew at the full resolution of the screen whatever the quality, with a near-black sky and stars almost gone.',
      'A pickup dropped by an enemy that a pickup you just took destroyed (a Pulse that kills an Elite) no longer vanishes: it now stays on the field for you to take.',
      'If the sound failed partway while starting, the next try now builds all of it again: before, part of it stayed tied to the failed try, and the sound could stay off until the page was reloaded.',
    ],
  },
  {
    version: '0.8.2',
    date: '2026-11-28',
    new: [
      "The campaign's ending now tells you the truth of the Ring before you choose: when Sovereign falls, the Ring and the Wake say what it kept and who it was keeping, one scene at a time; after the choice your ending plays scene by scene before the credits. Hold to skip to the choice or to the credits; a tap goes to the next scene.",
    ],
    improved: [
      'Sovereign, beaten, no longer breaks into pieces: it stays whole for the ending (with reduced motion it burns away where it fell).',
      "With the Scatter Coil, the Targeting Matrix's second rank now gives +20% damage to elites, heralds and bosses, as it does for the weapons that never aim; its lead added nothing to a fan that bursts so close.",
      "Heat Sink and Overclocked Core now tell, on the Harmonic and the Shard Halo, what they really add: the beam's own wait does not shrink and a Halo blade cuts only while it touches, so their damage grows less than the fire rate.",
      'A first-time tip now teaches the strafe after the dash: Z and C, or Space held with A and D, on a pad LB with the left stick (in Classic flight the stick alone), by touch STRAFE; it leaves once you slide sideways.',
      "With the new engine's clean drawing, the ending's Crucible shines brighter (its lamps and its heart, its last image above all), the heat stacks in Furnace Drift glow under their grilles, and distant lamps no longer show through what stands in front of them (a lamp under the deck in Salvage Lanes).",
    ],
    fixed: [
      "On a phone held sideways, the ending's choice now fits the screen: both options show every line, with no scrolling.",
      'If the same pilot was changed in another tab, any click in the Hangar (buying, licences, seals, Pressure, the starting card) now closes it and takes the game back to the start screen, instead of changing something that would not be saved.',
      'The key hints in the menu, the Flight Computer briefing and the pause screen show the keys and pad buttons you set in Settings, not the defaults; the first move tip names your movement keys too.',
      'In Settings → Controls, giving an action a key or pad button another flight action already uses now takes it from that action (its slot shows Set, dashed amber), so one key never does two things in flight.',
      'A Retry no longer doubles your rewards: XP, pickups and chests dropped by kills your shots made after the ship blew up are gone with those kills, the rocks come back as they were at your death, and an Overcharge keeps the time it had left then.',
      'A Tether that appears next to the ship no longer goes off at once: every one takes its half second to arm, as the first ones of a run did.',
      'A Tether that blows up later in a run flashes, shakes the screen and gives its brief stop again, like the first ones; some went off without any of it.',
      'Seeker Swarm missiles whose target is destroyed turn to the next enemy again; some flew off toward a corner of the field instead.',
      "The Herald of Silence's shards all turn after the ship at the same rate; now and then one turned twice as sharply and was harder to dodge.",
      'If part of the game fails to start, the loading screen now stays and says so, asking you to reload the page, instead of opening a menu whose Launch does nothing.',
      'With the Shard Halo or the Furnace Corona, the piloting trail no longer offers the Auto Turret, which does nothing for weapons that never aim: it goes in on its own when its turn comes and the same level-up already offers the next step, so the way to the Targeting Matrix and the Flight Computer stays open and takes one pick less.',
      "The turret no longer turns a Scatter Coil or an Arc Caster toward a target past their reach while one they can hit is in front: with the Targeting Matrix, the Afterburn Lance's longer lock could swing the weapon to a volatile rock far away, and the rock right ahead took no damage at all.",
      'With every card slot full and the hull whole, a level-up no longer offers a Hull Patch that would mend nothing: the Salvage Cache comes alone (with a hurt hull, both come, the patch first).',
      "After a Retry the fight goes on exactly where it stopped. A boss is back in the middle of the same attack (a beam still burning, arms still sweeping, a pull still dragging, a strike still announced), with its clocks, plates and mirrors as they were, and a Foundry Mother's escorts stay hers and count toward its limit, so it no longer builds extra drones. Every enemy keeps what it was doing: a Leech still holds what it had eaten (and no longer grows a little at each Retry), a hidden Shade stays hidden; the enemy shots that were in the air when you died fly on, and what your cards had set on enemies (a burn, a slow, a Singularity's pull) keeps going. The Retry still gives you a whole hull, the safest spot and 3 s untouchable, but a boss no longer forgets its attack, so a Retry against it is harder than before.",
      "Settings (F10, or View on a pad) open over the level-up cards, a chest's cards and the ending's choice, and over the pilots, and nothing reaches the screen underneath while they are open: Enter, Space, 1 to 3, the arrows, A or a tap picked a card, closed the chest or chose an ending without you seeing it. Closing Settings gives the choice back as it was, in sight; the ending's scenes still keep Settings closed until the choice.",
      "On a tablet, the ending's choice is drawn at a readable size: its smallest letters were about half as tall.",
      'Card texts no longer promise what a weapon cannot get: the Afterburn Lance sells no lock-on range to weapons that never aim or cannot reach that far (the Shard Halo, the Furnace Corona, the Arc Caster and the Scatter Coil), and the Heat Sink, the Overclocked Core, Gyro Servos and the Targeting Matrix tell the Halo what its speed-up really is: the blades may cut the same enemy again sooner.',
      "Launching from the map a sector that begins with a head start (every sector after the first), the scenes before the run (the story, the journey, the descent) no longer sit under a gold tint: the head start's level-up flash stayed lit over them until the run began.",
      "A flying tip (the dash, the shield, the first moves) still on screen when Sovereign falls no longer stays over the ending's scenes or dim behind its choice: it leaves at the last blow, and since it was not used the next run teaches it again.",
      'A flying tip still on screen when a sector is won or the ship is lost no longer shows faintly through the victory or game-over screen, across its title; it is back with the ship on a Retry.',
      "On a pad, changing the spread or the aim in the first seconds after Sovereign falls no longer writes its notice over the ending's first scene; the change itself still happens.",
      'Settings opened over the flight briefing, the end credits or the Codex no longer lets a key act on the screen underneath: Enter closed the briefing or the credits, and the arrows changed the Codex tab, without you seeing it.',
      'Every weapon now fires as fast as its numbers say: the shot clock threw away what was left over at each shot, so weapons fired a little slower than written (the Lance about 3.75 shots a second instead of 4) and fire-rate cards gave more or less than they promised (Heat Sink 3 gave the Lance +45% instead of +37%).',
      'Reactor Bleed and Grav Anchor now say what they do: their bonus holds while you are not thrusting, so turning and strafing keep it; the cards said any movement key ended it.',
      "The emergency brake's shove now throws enemies at its full strength for half a second before their own top speed holds them again: a slow enemy was held at once, so against a Husk the Reactive Brake's stronger shove made no difference.",
      'Starting a sector with a head start (the Crucible gives 26 level-ups) now plays one level-up flash, shake, slow motion and sound instead of one for every level at once.',
      "In a narrow window with a pad, the strip of pad buttons on Mission Control no longer covers the Hangar, Codex and Settings buttons, and in the Hangar a hull's line that does not fit (the Bastion's, the Solar Slicer's) breaks between its parts instead of leaving a lone number on the second line.",
      "On a short window (a small laptop), a new pilot's Launch button on Mission Control was hidden under the Ring and could not be clicked; Launch now always shows whole, the Ring takes less height, and when the sectors do not all fit their list scrolls on its own.",
      'On a smaller phone held sideways, the Launch button on Mission Control was off the bottom of the screen and could not be reached; it now always shows whole, the sector list and the line beside the difficulty scroll on their own when they do not fit, and the version moved to the top row so it no longer covers the Boss Rush tab.',
      "A Retry's countdown that ends while Settings is open now leaves the fight paused under it until you close Settings, instead of starting the fight while Settings was still open.",
      'With a scene playing, opening Settings (View on a pad) while Space or Start is held to skip no longer skips the scene underneath or jumps a line when you let go, and the SKIP hint steps aside while Settings is open, so a touch in its corner reaches Settings.',
      'View on a pad no longer opens Settings where it would be hidden: over the HUD editor or during the link into a run, where the pad then moved in a panel nobody could see.',
    ],
  },
  {
    version: '0.8.1',
    date: '2026-11-24',
    new: [
      'A pad now drives a pointer on every menu and overlay, as a mouse: the left stick moves the round reticle (slower over anything you can click), A clicks and drags, the right stick scrolls what is under it; the d-pad still steps item by item, B goes back and LB/RB switch tabs.',
      "The menu explains itself on a first visit, one line at a time in the flight tips' look: how to set up a run on Mission Control, where Salvage comes from in the Hangar, and a pointer to the Hangar once your Salvage first buys something. Campaign, the difficulty and the Hangar's Ship and Medals tabs gain a line of their own; Show Onboarding Tips brings the first-visit lines back.",
      'The ship can strafe from the start: Z and C, or A and D while you hold Space, or the left stick sideways (with the Flight Computer, hold LB; by touch, hold STRAFE). The side jets slide the whole hull without turning the nose, and the RCS System makes them push harder. The shield moves to LT on a controller.',
    ],
    improved: [
      'The death screen and the run\'s timeline name a special rock\'s kind, its blast included: "Killed by a Volatile Ring Fragment", "an Armored Ring Fragment"; a plain rock is still a Ring Fragment.',
      'The dark, flat stones in the menu’s background are now real rocks, small and far off by the Ring.',
      'Every shot now pushes the ship back a little, in every flight, and a slower gun kicks harder per shot: with no cards you correct it on the thrusters; the Braking System and the Flight Computer hold the ship in place.',
      'The Braking System waits until you let go of every key, a beat longer: a turn or a quick tap of thrust no longer bleeds your speed.',
      'Firing no longer shakes the whole ship: the barrels kick back and spring home, and the hull gives a little against the shot and settles. The hull also leans into turns and side pushes, and lifts its nose under the engine and dips it under the retro (none of it with Reduce Motion on).',
      'The camera has a narrower lens: the ship no longer seems to lean as it nears the sides of the screen (about half the lean it had there, and phones had the most), with the same part of the field in view.',
      'On a phone the camera comes closer, so the ship and the enemies look about as big as on a tablet, and it follows the ship sideways; red arrows at the screen edge point to enemy ships out of view and to any rock or shot that will hit you within two seconds. The wide view still opens when it did.',
      'The story aboard the Wake now plays at every campaign launch from Mission Control, not only the first; skip it if you have seen it. Next Sector after a win still flies straight to the journey.',
      'Skipping a scene is now deliberate: hold Space, Start (Options on a PlayStation pad) or the SKIP button on screen for 1.5 s, its outline filling as you hold, and it skips that scene for the next; a quick tap jumps to the next line. Any other key just shows how.',
    ],
    fixed: [
      'A layer no longer stalls after a Retry when the ship died in the blast of a Volatile rock or a Tether: clearing the field ends the layer again.',
      'Choose your pilot is no longer a dead end: Esc on the keyboard or B on the pad goes back to PRESS START (with the delete box open, they only close the box).',
      "The Flight Computer's briefing lines its keys up with their text again when you play on the keyboard or by touch.",
      'B on the pad or Esc pressed right after Launch, while the Wake’s link comes up, no longer brings PRESS START back over the run that is starting.',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-11-23',
    new: [
      'The ship now flies on its own thrusters: at the start nothing slows it, so it glides until you fire the retro (S) or turn and burn, and a spin keeps turning a while after you let go.',
      "The Flight Computer's flight is faster than the start, with a turbo that builds on a straight run, and the nose swings onto your keys with weight.",
      'Harmonic Plasma Lance has its own Thermal forms: Searing Beam (3 cards) leaves the beam’s line burning for 1 s and sets alight anything that crosses it; Sunspear (5 cards) makes the beam 50% longer, stays 0.5 s, and its line burns for 2 s.',
      'Three Arc cards make the Harmonic’s beam arc from its far end to the 2 nearest enemies; with five, every enemy the beam crosses starts a lightning chain of 3 jumps.',
      'Three Salvage cards make the orbs from Harmonic beam kills fly straight back to your ship; with five, the beam also sends every orb it crosses to you.',
      'Three Kinetic cards make the Harmonic’s beam throw the machines it hits back along its line and fling the fragments of rocks it kills outward; with five, rocks it kills also burst into shards that fly on along the beam and hit what is behind.',
      'Three Field cards make the Harmonic’s beam tug enemies near its line onto it and hold them for 0.5 s; with five, the beam leaves a gravity trench on its line for 1.2 s that drags nearby enemies onto it.',
      'Scatter Coil has its own Kinetic forms: Grapeshot (3 cards) makes a bolt that hits glance off into the next enemy ahead and burst again; Hailstorm (5 cards) hits 25% harder and glances twice.',
      'Three Thermal cards make a rock hit 3 times by one Scatter Coil volley catch fire inside and die into burning pieces; with five, machines catch fire too and each one set alight passes it to a neighbour.',
      'Three Arc cards make each Scatter Coil burst discharge into the 2 nearest enemies outside it, up to 4 bolts a volley; with five, into 3, each bolt jumping on once more and hitting much harder.',
      'Three Field cards make each Scatter Coil burst pull enemies within 60 px into its centre, then explode on the clump; with five, it pulls from 90 px and holds them 0.5 s.',
      'Three Salvage cards make a Scatter Coil kill throw a scrap shard that fires itself at the nearest enemy (orbs as before); with five, two shards.',
      'Seeker Swarm has its own Thermal form, Thermite: three cards make a missile lodge in what it hits, burn inside it for 1 s, then burst 60% bigger; with five, that burst throws thermite at 3 neighbours that sticks and burns.',
      'Seeker Swarm has its own Arc form, Storm Warhead: three cards make each missile burst throw a heavy bolt that leaps across 3 enemies; with five, across 5.',
      'Seeker Swarm has its own Field form, Gravity Warhead: three cards make each missile burst leave a gravity well for 0.6 s that pulls nearby enemies into it; with five, the well is bigger and the salvo’s other missiles home on it.',
    ],
    improved: [
      'Braking System now brakes your travel with the thrusters when you let go of the keys; RCS System steadies a spin, firmer at each level.',
      'The main flame bursts off the line, then holds a steady third while you keep the key down.',
      'Settings → Controls: Hull Control is gone; your cards choose the flight.',
      'The key hints and the first tip say S brakes; the piloting cards and the Flight Computer briefing describe the new flight.',
      'The engine sound follows how near you fly to your top speed, with no jump when you reach it.',
      'Overcharge Coil has its own version for three weapons: Seeker Swarm missiles fly faster and turn tighter, Scatter Coil flak bolts fly faster and further before they burst, and the Harmonic fires its beam every 3rd shot instead of every 4th.',
      'Thermal Lens has its own version for two weapons: it focuses the Scatter Coil’s fan (bolts closer together, +15% damage), and Seeker Swarm missiles find targets further away and hit harder on a direct hit.',
      'Chain Capacitor has its own version for three weapons: 1 Scatter Coil volley in 10 fires twice, 1 Seeker Swarm missile in 10 splits in two when it locks on, and 1 Harmonic beam in 5 fires twice along the same line.',
      'Recoil Dampers make Scatter Coil and Seeker Swarm bursts reach 25 px further (was 10 px).',
      'Three Kinetic cards make Seeker Swarm bursts 80% wider (was 50%); five, 120%.',
    ],
    fixed: [],
  },
  {
    version: '0.7.0',
    date: '2026-11-22',
    new: [
      'Stick Sensitivity in Settings → Controls: Low, Medium or High, for how hard a half-tilted stick pushes.',
      'Shots now push and spin the rock they hit.',
      'Every shot lights what it hits in its own color. The burn mark starts white-hot in that color and cools to lava, and glowing veins light the rocks around them.',
      'The Quarantine Grid’s planet is now a whole cracked world hanging in the distance, its night side dotted with dead cities.',
      'The version number sits in the menu’s corner: open it to see What’s new in each version.',
      'Every hull shows its years of service: worn leading edges, grime, scorched engines, hull codes and warning stripes, and rust on the old Bastion.',
      'Navigation lights: red and green at the wingtips and a white strobe on the antenna.',
    ],
    improved: [
      'The Crucible’s star now boils, with sunspots and a fiery rim, and is a little darker so the fight reads on top of it.',
      'On a controller, the engine flame, its sound and the side jets follow how far you push the stick.',
      'The menu music arrives sooner on a weak connection.',
      'Screen Shake Intensity and Hit Markers now take effect at once, even mid-run.',
      'Damage Numbers and Reduced Particles left Settings: they never did anything.',
      'With a controller, the story scene says PRESS Ⓐ TO SKIP.',
      'The Interceptor, Solar Slicer and Bastion have new hulls: curved bodies, a blue glass dome over the sensor, satin paint and brass trim.',
      'Paint, metal and glass catch the light as your ship turns.',
    ],
    fixed: [
      'iPhone: the game added to the Home Screen and opened sideways no longer plays in a small square.',
      'On a phone, the robot’s opening scene now waits for the install screen to close.',
      'iPhone: the “o” of the opening no longer goes blank after the robot hops out.',
      'Choosing an option in Settings → Controls with a controller no longer loses the highlight.',
      'Gold and crystal rocks break into gold and crystal pieces, not plain stone.',
      'A Warden’s death shakes the screen once, not seven times, and follows Screen Shake Intensity and Reduce Motion.',
      'The light of a hit now dims with Reduce Flashing.',
      'During the automatic brake, the jets that really slow the ship light up (nose, tail or sides) until it stops, not always the nose ones.',
    ],
  },
  {
    version: '0.6.1',
    date: '2026-11-21',
    new: [],
    improved: [],
    fixed: [
      'The same pilot open in two tabs no longer overwrites itself: a tab whose pilot changed elsewhere goes back to the title.',
      'Deleting a pilot from an old tab only deletes the pilot it asked about.',
      'Retry after dying in a replay keeps the recorded upgrades.',
      'Replays recorded before this version can no longer be played; the game tells you so.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-11-21',
    new: [],
    improved: [
      'The Crystal Choir’s crystals have a new look: fans of deep cyan shards, darker under the arena so the fight reads on top. The sector also loads lighter.',
    ],
    fixed: [
      'Controller, Classic flight: pulling the left stick back dashes backward and brakes, like S.',
      'Controller, Modern flight: the D-pad keeps full thrust while the right stick aims.',
      'Holding Escape to close Settings no longer throws you back to the title.',
      'A quick press on the controller restarts the two-minute wait on the menu.',
      'A pilot deleted in one tab no longer comes back from another tab.',
      'A replay recorded with another pilot’s ship plays with that ship.',
      'An Elite’s broken front shield no longer comes back whole on Retry.',
      'Picking two sectors quickly on the map no longer keeps the first one’s music.',
      'With Touch Controls on Auto, a finger still on the screen no longer steers after you press a key.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-11-21',
    new: [
      'Xbox controller in the menus: everything is reachable with a console highlight. LB and RB switch tabs, B goes back.',
      'Tap or click the game’s name on the menu to go back to the title and switch pilot.',
    ],
    improved: [
      'Xbox controller in flight: the sticks now push as hard as you lean them, with dash and shield on the shoulders.',
      'Music arrives sooner on a weak connection.',
      'The count marks on the Debris Wake’s wreck plates are now part of the plates, lighting up as the Quarry Maw counts.',
    ],
    fixed: [
      'iPhone: the opening’s robot no longer freezes mid-hop.',
      'Safari: the opening mark no longer shows upside down.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-11-20',
    new: [
      'Install the game as an app: an Install button on Android and on computers, and the two steps drawn for you on iPhone and iPad.',
      'A new icon, a gold-cracked rock, with the full name Asteroid Roguefield under it.',
      'Touch Controls in Settings → Controls on touch-screen computers: Auto or Always.',
    ],
    improved: [],
    fixed: [
      'Touch now works on screens that say they are a computer, like a Tesla’s or a touch laptop.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-11-20',
    new: [
      'Three pilots, each with their own progress. Choose your pilot after PRESS START; if you already played, you are Pilot 1 with everything kept.',
      'Delete a pilot, through a box that starts on Cancel.',
      'Escape on the menu, or two minutes without a touch, goes back to the title screen.',
    ],
    improved: [],
    fixed: [
      'If the browser refuses to save a pilot, the game says so instead of playing the wrong one.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-11-20',
    new: [
      'Play by touch on iPhone and iPad held sideways: a thumb stick where your thumb lands, and DASH, SHIELD and pause buttons.',
      'Every screen works by finger, and the HUD has its own layout on phones and tablets.',
      'Add the game to your Home Screen and play it full screen.',
      'A new Pipo Studio Labs opening: the little robot hops over the letters before the title appears.',
      'Loading lines that say what is loading, with a few jokes in between.',
      'The freighter scene has its own music and engine sounds.',
    ],
    improved: [
      'Upgrade cards fit a phone held sideways, no scrolling.',
      'Pressing the shield before you have it now answers with a small shake and a beep.',
      'The Amber Lance goes straight on to the next enemy.',
      'No more dark bands behind the texts over the scene.',
    ],
    fixed: [
      'Every new mission really is different, and the Daily Field is the same for everyone.',
      'The game no longer gets stuck loading when the browser blocks site data or a font fails.',
      'Music no longer stops for good after a death and Retry.',
      'Boss Rush shows New best again, and a tie no longer counts as one.',
      'Sector and Boss Rush times stop when the Warden dies.',
      'Dash or shield pressed during the pause no longer fire on resume.',
      'Replays play with the recorded Hangar setup, not yours.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-11-18',
    new: [
      'First beta shared with friends.',
      'Ten campaign sectors, from the Debris Wake to The Crucible, each guarded by a Warden.',
      'Four ways to play: Campaign, Descent, Daily Field and Boss Rush.',
      'Three ships (Interceptor, Solar Slicer, Bastion) and seven weapons.',
      'Upgrade cards every second level, ten per run, with piloting cards that take you from a simple glide to full flight.',
      'The Hangar: medals that pay Salvage, licenses, and the Pressure ladder above Warden.',
      'A story scene aboard the Wake on your first campaign launch.',
      'Recorded music for every sector and boss.',
      'Every hit is physical: rocks break along their own cracks and machines come apart piece by piece.',
    ],
    improved: [],
    fixed: [],
  },
];
