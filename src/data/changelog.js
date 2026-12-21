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
    "When a card you take lights a family's Synergy (3 cards) or its Apex (5 cards), its sound plays and the HUD's feed names it in the family's colour as play resumes, for all six families. The Apex has a sound of its own, lower, wider and longer than the Synergy's, and when one card lights both, the Apex's is the one you hear. An Apex was silent, and so was the Maneuver family at both; nothing on screen said either had lit.", // not confirmed
    'The Gravity Well is a real well: a gold vortex opens at a point of the field, with a dark eye and arms spiralling in. It takes a second to open and then, for as long as it lasts, pulls the ship, the rocks and the machines within 240 px toward its eye as well as the orbs — gently, far below your engine and your Dash, enough to bend a course and to heap rocks and enemies over the treasure. Bosses, Heralds and a Shade in phase are not moved. A Retry brings it back where it was, with the time it had left.', // not confirmed
    'Each hull has a trait of its own, said in one sentence in the Hangar. Interceptor: the combo window lasts 0.5 s longer. Solar Slicer: the Dash cuts the enemies it touches for 40, and a kill by the cut gives back 40% of the Dash cooldown (bosses, Heralds and a Shade in phase are not cut). Bastion: hits on the bow do 30% less damage.', // not confirmed
  ],
  improved: [
    'The Braking System now works in a curve too: in the classic flight, while the engine or the reverse holds, and for a quarter second after you let go, the side jets work off the slide across the nose, so the ship goes where it points sooner. Firmer at each level of the card, and firmer still with the RCS System, as those jets are.',
    'With the Braking System, turning with the engine let go no longer lets the ship slide on for as long as you hold the turn: after a quarter second the brake comes in at a third of its strength, and whole once the turn lets go too.',
    "The Emergency Brake (Braking System, level 3) goes off as a blast of pressure in your engine's colour: a white-hot flash at the hull, flames dumped all round it and a burst thrown the way you were flying, then a shell of hot exhaust that rides out to the edge of the shove and fades, where it drew a thin cyan ring and a small fan of flame at the nose. Blink lands with the same blast, even all round, where it drew the same thin ring. Reactive Brake's two levels are now Charged Blast and Detonating Blast.",
    'On a window larger than 1440x900 (a 1080p, 1440p or 4K screen) the HUD, the pause screen, the story captions, the layer banner, the boss introduction, the next-wave counter, the first-run tip, the hold-to-skip hint, the remote link, the damage arcs, the arrows to targets off screen and the HUD editor keep the share of the window they have at 1440x900: they stayed at a fixed size and came out tiny on a 4K screen. On a 1080p screen all of them are 20% larger than before. The Classic HUD layout, which kept one size whatever the window and ignored the HUD Scale setting, now follows both.', // not confirmed
    'By touch, the Settings gear also shows on the chest, the flight briefing, the story and travel scenes, the game-over and victory screens and the end credits. The button of the notice a phone shows in the browser is a full finger tall.', // not confirmed
    'Chain Reaction, the Arc family’s 3-card bonus, also raises the combo’s ceiling by 0.5: from x2.0 to x2.5, or x3.25 with Bounty Ledger at its third rank. Bounty Ledger’s ranks now say what they add to the ceiling.', // not confirmed
    'The three Heralds answer your fire: a shot pushes and tips them on a soft spring, steady fire holds them leaning, the hit shows where it landed and the Solar Flare’s burn shows on them. Their death has a sub-boss’s weight: the pieces break violet-hot, with a fireball their size and a violet flash. When that kill also gives you a level, the card screen waits about a second, so the death plays whole instead of being covered.', // not confirmed
    'The Afterburn’s burning strip reads as fire on the floor: a glow over its whole reach, a ragged hot band, embers hopping and sparks snapping, cooling to a dull red and out when its damage ends. It was a thin amber bar that nearly merged with the engine’s flame.', // not confirmed
    'The Dash’s protection shows as a wave of light at the bow, on the side the Dash is going (the tail, when you Dash backwards), swept back along the hull; it was a thin flat ring around the ship. It lasts as long as the Dash’s own protection, Phase Skin included: a Dash made inside a longer protection (after a hit, after a Retry) shows the wave for that time and then goes back to the blink. Reduce Flashing dims its first flash.', // not confirmed
  ],
  fixed: [
    'In the classic flight, the emergency brake (Braking System 3) now fires with the reverse held while you turn a little too: a touch of the turn, or the right stick on a controller, called it off.',
    'Hunters and Weavers circle the ship at the distance their design gives them, and Warden Null in its second stage backs away between its charges instead of clinging to the ship: their orbit was turned inside out, pushing them farther away once past that distance and pulling them onto the ship once inside it, and nothing bent their path onto the circle. Around a ship that holds still in open field Hunters and Weavers now settle on that circle and stop crossing the edge of the screen; around a ship in flight they swing about it, and with the ship close to an edge Weavers still cross the edge.', // not confirmed
    "Orb pulls no longer cancel each other: a Gravity Well that began while a Magnet was pulling did nothing for its whole 8 seconds, and Warden Null's push or a Magnet wiped any pull already running. Now the strongest one moves the orbs and the others take over when it ends; Wide Net's pulse no longer waits for a Gravity Well.", // not confirmed
    'A Retry brings back the Sensor Jam that was running when the ship was lost, with the time it had left: its clock ran on in the seconds before the game-over screen, so after the Retry the radar cleared too early, or was already clear.', // not confirmed
    'On a phone held sideways, the card screen’s line of cards and piloting trail no longer sits under the Reroll, Banish and Hold buttons, where on a narrow phone it also took their taps.', // not confirmed
    'Casters that arrive together no longer fire in step: each one’s first shell comes a little earlier or later than the others’ (75% to 125% of its interval).', // not confirmed
    'In the Hangar, the line under the hull is three rows on purpose — name and role, the stats, the hull’s trait — and no longer breaks where it pleases (the Bastion’s stats wrapped under the frame); on a phone the frame keeps its size from one hull to the next.', // not confirmed
    'A Shade in phase no longer spreads the Solar Flare’s burn to its neighbours, and a card’s pull or slow no longer drags or slows it while nothing can touch it.', // not confirmed
  ],
  unseen: [
    'A card choice still on screen when the ship gained another level was owed at the pilot’s level, not its own: after a Retry or a sector win the higher level would be dealt twice and the lower never (the weapon card guaranteed at level 2, or a piloting card). The card screen stops play, so it takes a death or a win in the very step the screen opens, after two levels gained at once; nobody is likely to have met it.',
    'A Retry also puts back the clock of a Solar Flare running at the death; its stun already came back with the enemies, so nothing on screen changes.',
    'Recordings of a run made before this version are refused (replay version 17): the Braking System flies differently in a curve, three enemies orbit differently, the Gravity Well moves the field, each hull has a trait and a Caster’s first shell varies, so they would no longer play back the same; players cannot make replay links yet, so nobody notices.',
  ],
};

export const RELEASES = [
  {
    version: '0.8.4',
    date: '2026-12-09',
    new: [
      'The Hangar sells a permanent part that gives one more retry per run.',
    ],
    improved: [
      "The Wake and the Ring have new voices, recorded line by line and chosen by ear, each with its own radio sound, and the five lines of the revelation that had no voice now have one. Thirteen lines of the story and the journeys changed a few words to match what is said. The opening's pictures stay a little longer on screen (29 seconds in all, from 25) so that each line ends before its cut.",
      "The menu and the Hangar are now drawn exactly the way the game is, by the same code: the same colours and contrast, the game's fine grain and soft dark corners, rocks that catch the sky's light, and a ship in the Hangar lit as in play, its engine glowing.",
      'The menu now follows your graphics settings, as the game does: Quality, Post-Processing, Bloom, Bloom Intensity and Antialiasing change the menu too, and the automatic quality watches the menu as well, so a slow machine is no longer made to draw the title screen at full cost. What it settles on in the menu carries into the run.',
      "The ten sectors' places under the arena are lit now: each one's lamps, embers, crystals and vents throw light on the structures around them, and the structures shade one another, where every surface used to carry one flat tone. The place stays background: under the arena it darkens and calms, so the ship, the rocks and the arena's border stay the easiest things to see.",
      "The same ten places have surfaces now. The built ones wear worn plating: seams, hatches, pipe runs, faded paint, and wear gathered along the edges; the rock ones wear layered, fractured stone; and every loose rock in them is the game's own rock shape.",
      'The signal of the opening story is a star now: a small white core with long thin spikes, wavering on the same pulse and sound as before, with a lens streak and faint ghosts that travel as the camera pans a few degrees.',
      "The rocks of the opening story are the game's own asteroids, craters and all, composed for each shot: one large in the foreground, a few in the middle distance, small silhouettes far off. The story's first shot has a faint lens on its sun.",
      "The loose rocks far below the arena are the game's rock shape, in seven different shapes spread over more depths, where they were one regular many-sided die repeated, and they fade into the place's haze with distance, the deeper ones more: soft lumps that sit in the scene, where they were black cut-outs on top of it.",
      "The Prime Gate's rim beam is built in sections now, with collars, trim plates and a pipe run along it, where it was one plain bar.",
      'On the Low quality setting the rocks of the opening story keep their craters and their relief, where they turned into smooth lumps.',
      'In the ending, the rocks around the freighter at home turn slowly, where they stood still.',
      'The cradle the freighter lies in at the end of the story is built structure now: a plated bed, girders with collars, rails and a faded hazard band, where it was plain boxes the dusk painted flat blue.',
      "In that same last image, the Crucible's arcs around the freighter read as dark, warm structure, where the haze filled them with flat blue.",
      'On the journey between sectors the Ring passes close to the camera, and it wears worn plating now: fine panels up close and larger hull plates a little farther off, where it was plain light-grey boxes.',
      "The menu screens fit the screen: on a screen bigger than a laptop's (Full HD, 1440p, 4K, ultrawide) the title screen, the menu, the Hangar, Settings, Codex & Log and the pilots are drawn larger, in the same proportions as on a laptop, where they used to keep one size and huddle in a corner (on a 4K screen, a small corner of it).",
      "In the story's launch and on every journey between sectors the ship's engine is the game's own engine now, heard from the camera: loud when the jet is big and close, loudest as the ship passes in front of the camera, with the pitch falling as it goes by, quiet when it coasts, and silent through a jump's white flash. One steady rumble used to play through most of the journey, and the pass in front of the camera had no engine sound.",
      "Playing by touch, a gear in the top-left corner opens Settings while the cards or the ending's choice are on screen. A keyboard had F10 and a controller had View for this; a phone or a tablet had no way in.",
      "When a sector's boss falls, its chest, its tokens and the hearts on the field fly to the ship along with the experience, and the victory screen waits for them: none of the spoils is left behind.",
      'Going on to the next sector, the ship keeps the hull and the retries it had left, where both came back whole. A new run from the map still starts whole, with one retry.',
      "Once a sector's last boss falls, no more rocks drift in and Overclocked Core stops draining the hull while the spoils fly to the ship, so that loss no longer travels to the next sector; in Descent and the Daily Field both come back when you keep playing.",
      'Controller: the strafe is one thing now, in both flights: LB slides the ship left and RB slides it right, each on its own. The left stick no longer slides the ship sideways, and the dash moved from RB to RT. With the Flight Computer, LB and RB (and Z and C on the keys) slide the ship even while you steer: the nose holds and the steering waits until you let go. If you played with a controller before, your saved buttons move to this layout, except the ones you had changed yourself.',
      "The bosses' attacks that fired in silence have sounds now: the big bosses' fans, volleys and rings, the Interdictor's locking beams, the Kiln Engine's slag, the Quarry Maw's rock salvos, the Gatekeeper's dash, the Sovereign's split, and a warning before each boss's big move.",
      'Every boss presses harder as its fight goes on: its last stage comes twice as fast as its first and costs the hull about twice as much a minute, the stages between in even steps, and each stage keeps the attacks of the one before and adds one. The last stage lasts at least as long as the first, where some bosses melted in their last seconds.',
      "No single hit of a boss takes more than a fifth of the hull: one touch of the Interdictor's cage or beam took close to a third.",
      "Some bosses fight differently in places: Prime's last stage charges instead of firing volleys, and it calls its minions half as often; the Foundry Mother keeps to the middle of the field, its arms reach farther and, late in the fight, swing back, in small hits instead of one big one; the Interdictor's last stage fires four wider beams; Warden Null folds its plates in while it charges, where it dragged them through the ship; the Sovereign's wall rests a moment after it hits, where it could pin the ship and hit it again and again; and the Quarry Maw opens with five faster rocks instead of three.",
      "The bosses' pace rises along the campaign, a step with each sector and a breath at the start of each chapter, and each boss's hits were weighed again: the bosses in the middle of the campaign no longer cost the hull almost nothing, and each fight costs a little more than the one before.",
      'A boss aims at where the ship is in its first stage, and more and more at where it is going as the fight goes on: circling at a steady speed no longer dodges a late stage.',
      "A boss notices a pilot who keeps far away: after five seconds at the far edges, Warden Null turns its rings so a shot flies at the ship and the Foundry Mother's arms reach as far as the ship is, where staying far was safe.",
      "The Quarry Maw's rocks fly where they are aimed: they were spat from one point and knocked each other off their lines.",
      'The boss bar marks where each boss changes stage, where it marked the same places for every boss.',
      "The Herald of Dust's wall of rocks makes a sound as it rises, where it rose in silence: the Herald's own arrival sound, heard where the wall stands.",
    ],
    fixed: [
      'The credits name every tool behind the sounds and the voices: Stable Audio, which made 25 of the sound effects, was missing, and so was the tool that recorded the new voices.',
      "The Sovereign's warnings (the wall, the lanes, the cone and the split line) were drawn only in the first fight against it: in a second fight without reloading the page, after a retry for instance, its attacks came with nothing on screen. They are drawn in every fight now.",
      'After the browser loses its 3D picture and gets it back in the middle of a fight (a phone locked and unlocked, a laptop waking up), the game prepares again, in the background, what its loading had prepared, where the next boss, Elite or explosion used to be prepared on the spot the first time it showed.',
      'The freighter of the opening story keeps its reflections after the browser loses its 3D picture and gets it back (after the computer sleeps, for instance): it used to turn dull and dark until the page was loaded again.',
      'With more than eight pickups of one kind on the field at once, the ninth and later ones were there but not drawn. All of them are drawn now.',
      'The same with chests: a fifth chest waiting on the field, with its beam and its halo, was not drawn. Every chest is drawn now.',
      'When a great many things broke at once, the pieces of the latest kill were the ones left out. The newest pieces now take the place of the oldest.',
      'About two seconds after the ship is destroyed, when the last of its burning pieces is gone, the game froze for one frame (about 60 ms on a fast computer, longer on a slow one). It no longer does.',
      "When the Ring wakes, at a win in the Crucible or in Warden's Reach and in the story's ending, large flat lilac slabs used to lie across the arena and over the star. They are gone: the waking is the Ring's own light now.",
      "On a small phone held sideways, the Flight deck's Launch button was cut off below the screen and the Destination's rows slid under Next. A menu screen taller than the screen now scrolls, so every button can be reached.",
      'On a small phone, the chapter names of the sector map were drawn over one another. A name too long for its column is cut short now.',
      'On a phone held sideways, Settings squeezed its list of sections into a strip that showed one of them. The sections are a column on the left again.',
      'On a tablet, a narrow window or a square one, the 3D ship of the Destination and the Flight deck was drawn over the chapters and the panel. It now shows only in the free space beside them, and not at all where there is none.',
      'The pilot buttons (Continue, Delete, New pilot) are tall enough for a thumb on a phone and a tablet.',
      'On a phone, with all three Pressures open, the difficulty buttons cut their names ("Pressure" without its number). The number goes to a second line now.',
      "On a phone, the Hangar's welcome line covered the hull's picture on a first visit. It has a line of its own above the panel now.",
      "The menu's smallest letters (labels such as Hull and Difficulty, the steps, the sector map's endings) went from 9 or 10 pixels to 11.",
      "The first time Quality went to Medium or Low in the middle of a fight (by hand or by the automatic setting), the game built a graphics program for the picture's last step on the spot: a frame of 8 to 15 ms on a fast computer, 100 ms once when the browser had nothing cached. That program is now built while the game loads. Measured on the Mac: one program built at the step in every run before, none after.",
      'On a slow computer, the scenery of the next sector was assembled in one go in the middle of the fight: a single pause of 68 ms with the processor slowed six times, 46 ms at four times. It is now assembled a little each frame: its longest piece went to 10 ms and 6 ms, and the scenery comes out exactly the same. Frames over 33 ms in that stretch of the fight did not change in number (other work causes most of them).',
      'On an iPhone or an iPad the game stayed silent from the first screen to the last, every time it was opened: the sound was never switched on at the first touch, and nothing switched it on later. It is switched on at that first touch now and woken at every touch after it, also when the game comes back from the background.',
      'A long campaign no longer piles up memory as it goes: every journey between sectors kept the places it flew past in memory after they were taken down, about 4 MB a journey (39 MB by the tenth sector, more with every sector after). They are let go now. Measured in the running game; nothing on screen changes.',
      "After the ship is lost, nothing new arrives under the last transmission and the game-over screen: no next layer and no layer title cutting the last words (which then were spoken a second time), and none of the layer's own machines, swarms, rocks or field events still to come. What is already on the field goes on until the game-over screen opens: its enemies keep drifting and a field event already running keeps counting down; once that screen is up the whole field stands still, as it always has. A Retry picks up the layer where the ship was lost.",
      'A transmission interrupted by a banner carries on from where it stopped instead of being spoken again from the start: the voice picks up where it was cut and the text where it was typed. A line interrupted that way is dropped, not resumed, when a Retry starts or the skip key is pressed.',
      'Controller: the first tip, how to fly, stayed on screen while you flew with the sticks and left only on the D-pad, so the dash and slide tips never came. Flying with the sticks now completes it.',
    ],
  },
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
