// src/data/story.js

import { deepFreeze } from '../utils/deepFreeze.js';
import { listContent } from '../content/registry.js';

// What is said to the pilot (docs/NORTE.md §1, §7 pillar 1; the campaign's
// script is docs/ROTEIRO.md). Each line stays under 90 characters so it fits
// the transmission banner on one or two rows.
export const STORY = deepFreeze({
  speaker: {
    ring: 'THE RING',
    wake: 'WAKE',
    prime: 'WARDEN PRIME',
    choir: 'THE CHOIR',
    null: 'WARDEN NULL',
    'quarry-maw': 'QUARRY MAW',
    gatekeeper: 'GATEKEEPER',
    'kiln-engine': 'KILN ENGINE',
    'prism-crown': 'PRISM CROWN',
    'foundry-mother': 'FOUNDRY MOTHER',
    interdictor: 'THE INTERDICTOR',
    sovereign: 'SOVEREIGN',
    dust: 'HERALD OF DUST',
    heat: 'HERALD OF HEAT',
    silence: 'HERALD OF SILENCE',
  },
  // Spoken by the Ring as each biome begins.
  chapter: {
    'outer-ring':
      'Outer Ring. Sectors one through nine hundred. Atmosphere: none. Visitors: one.',
    'dense-core':
      'Dense Core. Mass high, light low. The heat you see is the Ring, still thinking.',
    'wardens-reach':
      "Warden's Reach. Structure intact. Law intact. No vessel is logged past this point.",
  },
  // Spoken by the Ring as a sector run begins, in place of its biome's line
  // (docs/ROTEIRO.md); a sector without one keeps the biome's.
  sector: {
    'debris-wake':
      'Debris Wake. What the Ring let go of. All of it is still counted.',
    'salvage-lanes':
      'Salvage Lanes. Cargo has moved here for a thousand years. The schedule still runs.',
    'prime-gate':
      'Prime Gate. Last opened: a thousand years ago. Power: nominal. Keeper: on station.',
    'furnace-drift':
      'Furnace Drift. The Core vents here. It has not been allowed to cool.',
    'crystal-choir':
      'Crystal Choir. Nine voices sang this seam shut. Six are crystal now.',
    'dense-core':
      'Resonance Chamber. Voices: three of nine. Seams held: all of them. For now.',
    'assembly-graveyard':
      'Assembly Graveyard. The same chassis, built again. Order received once. Never closed.',
    'quarantine-grid':
      'Quarantine Grid. Nothing leaves. That was the last order anyone gave on purpose.',
    'wardens-reach':
      'Null Boundary. Cut made by the operators. Guard posted: one. Nothing logged past it.',
    'the-crucible':
      'The Crucible. All orders arrive here. Two of them cannot both be obeyed.',
  },
  // Written, not spoken: where the pilot is and why, under the chapter title
  // as a sector run begins.
  context: {
    'debris-wake':
      "The Ring's scrapyard. Our power signal is somewhere in here.",
    'salvage-lanes': "The Ring's old cargo route. The signal leads through it.",
    'prime-gate': 'The outer wall of the Ring. The way in is a guarded gate.',
    'furnace-drift':
      'Inside the Ring, where the core vents its heat. The power we came for.',
    'crystal-choir': 'A crack in the Ring, sealed with singing crystal.',
    'dense-core': 'A vast hall inside the Ring. The cracks are wider here.',
    'assembly-graveyard': "The Ring's shipyards. Something is still building.",
    'quarantine-grid': "A fence of beacons in a dark planet's shadow.",
    'wardens-reach':
      'Where the Ring was cut in two. Nothing is charted past here.',
    'the-crucible':
      'The centre of the Ring. Whatever gives the orders is here.',
  },
  // Written under a boss's name card, keyed by its kind: what the machine is.
  bossContext: {
    'quarry-maw': 'A mining machine that still eats stone, and counts it.',
    gatekeeper: 'Keeper of the cargo lane. We are not on its list.',
    prime: 'The first Warden: an old guard machine, posted at the gate.',
    'kiln-engine': 'A furnace machine that keeps the core burning.',
    'prism-crown': 'It still holds the note of six silent voices.',
    choir: 'The last three of the nine voices that sang the Ring shut.',
    'foundry-mother': "Continuance's last builder. It never stops.",
    interdictor: 'The keeper of the quarantine. Nothing leaves.',
    null: 'The last Warden, guarding the cut. It asks for silence.',
    sovereign: 'The voice at the centre. It obeys two orders at once.',
  },
  // The Wake's log on the campaign map: what happened and what the crew
  // guesses it means, one entry per sector won (keyed by sector), after the
  // one written before the first launch. It never tells what has not
  // happened yet.
  log: {
    prologue:
      'We are the Wake, an old freighter, and our reactors are failing. A power signal is coming from the Field: the wreck of the Ring, a giant structure broken a thousand years ago. We fly our interceptors by remote link. We can lose a hull, not a pilot.',
    'debris-wake':
      "We came for scrap. But every piece out here is still being counted, and a mining machine was still eating the stone. Abandoned places don't do that.",
    'salvage-lanes':
      "The cargo convoys still run on a schedule a thousand years old. A gate machine closed the lane because we're not on its list. Someone is still dispatching all this. My guess: whoever keeps the gate ahead.",
    'prime-gate':
      'Its keeper was a Warden, an old guard machine. It said you were counted, and that the Ring is broken, not abandoned. Somebody is still looking after this place. Past the gate is the heat we came for.',
    'furnace-drift':
      "Deep in, the Ring's core still burns. Every furnace you put out, our reactors climb. My guess: the heat rides home on the same signal that called us. Whatever this place is, it's feeding us.",
    'crystal-choir':
      "Nine machine voices once sang a crack in the Ring shut; the logs call it a seam. Six of them are crystal now. When the crown that kept their note went dark, the seam stayed open. Mara finally slept. I didn't.",
    'dense-core':
      "The last three voices said it as they broke: they weren't guarding a treasure, they were holding something shut. Every machine we stop, the cracks open wider. I think we're the ones opening them. We have our power. We could turn back now.",
    'assembly-graveyard':
      "Shipyards building the same hull, again and again, on an order nobody closed. The Ring says it stores eleven million citizens. I don't think they're people any more. I think they're records: memories it kept when it couldn't keep them alive.",
    'quarantine-grid':
      "These fences point inward. They weren't keeping us out; they were keeping something in. The beacons repeat the name the foundry wore: Continuance. Nobody aboard knows what it is.",
    'wardens-reach':
      "The operators cut their own Ring here and left one guard. Null kept something asleep for a thousand years, and with your last shot it woke. Our charts end here. The signal doesn't.",
    'the-crucible':
      'At the centre, Continuance was keeping two promises at once: protect its people, and rebuild them out of anything, us included. In the end it handed the choice to you.',
  },
  // The story before the first campaign's journey (render3d/storyScene.js):
  // one line at the start of each of its shots, in order (the last shot,
  // the launch, has none).
  prologue: [
    {
      speaker: 'wake',
      text: 'Pilot, this is the Wake: an old freighter, and our home.',
    },
    {
      speaker: 'wake',
      text: 'But her reactors are failing. Soon, we go dark.',
    },
    {
      speaker: 'wake',
      text: 'So we searched for power. Out here, we found a signal.',
    },
    {
      speaker: 'wake',
      text: 'It comes from the Field: the wreck of the Ring.',
    },
    {
      speaker: 'wake',
      text: "That's where you come in. You'll fly our interceptor.",
    },
  ],
  // The journey to each sector (docs/ROTEIRO.md), keyed by the sector it
  // flies to: the opening to the first, then one between each pair. Spoken
  // in order over the travel scene (src/modules/ui/runCinematics.js) by the
  // Wake or the Ring (a `speaker` key above).
  travel: {
    'debris-wake': [
      {
        speaker: 'wake',
        // the Wake's first word says whose ship it is
        label: 'WAKE · YOUR SHIP',
        text: 'That signal could keep our lights on. Bring back what you can.',
      },
      {
        speaker: 'wake',
        text: 'Link is clean. The interceptor is yours. We lose a hull, not you.',
      },
      {
        speaker: 'ring',
        text: 'Visitors: one. Returning citizens: unresolved.',
      },
    ],
    'salvage-lanes': [
      {
        speaker: 'wake',
        text: "That voice keeps counting everything out here. Abandoned places don't do that.",
      },
      {
        speaker: 'ring',
        text: 'Lane assignment: none. Proceed uncounted. Briefly.',
      },
    ],
    'prime-gate': [
      {
        speaker: 'wake',
        text: 'The gate ahead has power. A thousand years, and it has power.',
      },
      { speaker: 'ring', text: 'Gate log updated. Prime is counting.' },
    ],
    'furnace-drift': [
      {
        speaker: 'wake',
        text: "We're through. Deeper in, the Ring still burns. That heat is the power we came for.",
      },
      {
        speaker: 'ring',
        text: 'One hull past the gate. The record does not have a word for you.',
      },
    ],
    'crystal-choir': [
      {
        speaker: 'wake',
        text: 'Reactor crew is cheering. Every furnace you put out, our lights get steadier.',
      },
      {
        speaker: 'wake',
        text: 'Odd thing. When that furnace went cold, the cracks out there got wider.',
      },
    ],
    'dense-core': [
      {
        speaker: 'wake',
        text: "That wasn't a weapon back there. It was holding something closed. Go carefully.",
      },
      {
        speaker: 'ring',
        text: 'Resonance failing. Seam width: increasing. Cause: one hull.',
      },
    ],
    'assembly-graveyard': [
      {
        speaker: 'wake',
        text: 'We have the power we came for. We could turn back now.',
      },
      {
        speaker: 'wake',
        text: 'But the signal moved deeper in. And now it carries our name. The Wake.',
      },
    ],
    'quarantine-grid': [
      {
        speaker: 'wake',
        text: 'That foundry builds the same ship forever. Nobody was left to tell it to stop.',
      },
      {
        speaker: 'ring',
        text: 'Quarantine ahead. Drawn by the operators who ran us. Not against you. Against us.',
      },
    ],
    'wardens-reach': [
      {
        speaker: 'wake',
        text: 'The operators broke their own Ring. On purpose. Then left a guard on the pieces.',
      },
      {
        speaker: 'wake',
        text: "Pilot... a guard, on a broken Ring. I think it's waiting for someone like us.",
      },
    ],
    'the-crucible': [
      {
        speaker: 'ring',
        text: 'Continuance resumed. Archive: eleven million citizens. Restoring. Materials required.',
      },
      {
        speaker: 'wake',
        text: "It's pulling the Field back together. Pilot — it's pulling at us. At the Wake.",
      },
      {
        speaker: 'ring',
        text: 'Returning citizens: resolved. The Wake. All aboard are counted.',
      },
      {
        speaker: 'wake',
        text: "There's a center. Whatever gives the order is there. Go.",
      },
    ],
  },
  // Spoken by the Ring the first time a support machine is ever seen (the
  // Codex's first meeting): the `sighting` line of its content file.
  // Machines without a line arrive unannounced.
  sighting: Object.fromEntries(
    listContent('enemies')
      .filter((enemy) => enemy.sighting)
      .map((enemy) => [enemy.id, enemy.sighting])
  ),
  // Warden Prime, as a Boss Rush opens on its gate.
  bossRush:
    'Three gates. Nothing between them. You will be counted at every one.',
  // The Ring logs a Hangar purchase, keyed by item id.
  hangar: {
    'bastion-hull':
      'Escort hull logged: Bastion. Built to bring others home. Carrying one.',
  },
  // What each boss says, keyed by its kind (Wardens and Sentinels alike), in
  // the campaign's order. warning: on 'boss-warning', the layer before it.
  // last: as its final phase begins. defeated: on its 'boss-defeated' (after
  // Warden Null's on the run's last layer comes `victory`).
  boss: {
    'quarry-maw': {
      warning:
        'Quarry unit active. Stone is counted before it is eaten. So are hulls.',
      last: 'Intake widened. Sorting continues. Nothing here is thrown away.',
      defeated:
        'Quarry Maw offline. The stone goes uncounted. Prime will ask why.',
    },
    gatekeeper: {
      warning: 'Lane closed. Gate holds. You are not on the manifest.',
      last: 'Schedule slipping. Second pass authorised. The lane stays closed.',
      defeated: 'Gate open. One hull through. Prime has been told.',
    },
    prime: {
      warning:
        'Salvage pilot. You are counted. The Ring is broken. It is not abandoned.',
      last: 'The count does not close with you in it. Prime will correct the count.',
      defeated:
        'Prime yields. The record is kept. Below, the Choir is already singing it.',
    },
    'kiln-engine': {
      warning:
        'Furnace lit. Core temperature rising. One hull, unlisted, entering the fire.',
      last: 'Vents sealed. Pressure: rising. The fire has one place left to go.',
      defeated:
        'Kiln Engine cold. Heat released: all of it. Seams: one, opening.',
    },
    'prism-crown': {
      warning:
        'Six voices sleep in the crystal. The Crown still carries their note.',
      last: 'The note is cracking. Six sleepers stir. The Crown holds them a little longer.',
      defeated: 'The Crown is dark. The note has stopped. The seam has not.',
    },
    choir: {
      warning:
        'We are three. We were nine. We sang the Ring closed. We will sing you still.',
      last: 'The hymn thins. The seam hears the gap. Do not be the gap.',
      defeated:
        'The hymn breaks. We were not guarding it. We were holding it shut.',
    },
    // `last`: the order it cannot close.
    'foundry-mother': {
      warning:
        'Assembly line active. Chassis count: unfinished. Intruder count: one.',
      last: 'Order open. Build the chassis. Build the chassis. No one closes the order.',
      defeated:
        'Foundry Mother stopped. The line is still. The count is wrong and will stay wrong.',
    },
    // `last`: what the boundary is for.
    interdictor: {
      warning: 'Quarantine holds. Boundary drawn. You are inside it.',
      last: 'The boundary was never for you. It keeps the Ring from hearing. You are loud.',
      defeated:
        'Interdictor offline. The boundary is open. Null has been waiting for this.',
    },
    // `last`: its shell shed, it says why it wanted stillness.
    null: {
      warning:
        'I am the stillness the Ring kept for its ending. Come closer, ember. Be still.',
      last: 'Stop. Every shot is a voice. It is listening for one.',
      defeated:
        'Still... no longer. It hears you now. I kept it asleep a thousand years.',
    },
    // `last`: the two orders at once.
    sovereign: {
      warning:
        'Protect them. Rebuild them. I will do both. You are material for the second.',
      last: 'Protect. Rebuild. Protect. The orders do not agree. I do not stop.',
      defeated:
        'Orders... unassigned. Operator present. Operator: you. Choose.',
    },
  },
  // Herald lines, keyed by kind: spawned on 'herald-spawned', defeated on
  // 'herald-defeated'. Dust counts, Heat reads temperatures, Silence barely
  // finishes a sentence.
  herald: {
    dust: {
      spawned:
        'Inventory: nine hundred sectors. Stone, metal, one hull. The hull is not on the list.',
      defeated:
        'Struck from the record: one Herald. Remaining: stone, metal, one hull. Recounting.',
    },
    heat: {
      spawned:
        'Core: four thousand kelvin. Your hull: three hundred. The difference will be corrected.',
      defeated:
        'Cooling. Twelve hundred. Nine hundred. The Core is still hotter. It is waiting for you.',
    },
    silence: {
      spawned: '...past here... nothing answers. Not the Ring. Not you.',
      defeated: '...broken... Null hears... still...',
    },
  },
  // One is picked with the seeded random when the pilot dies.
  // The pilot flies by remote link from the Wake: a hull is lost, not the
  // pilot (docs/ROTEIRO.md).
  death: [
    'Link severed. Interceptor lost. The Field keeps the hull.',
    'Hull returned to the count. The Wake has another. The Ring has patience.',
    'Signal lost. The Ring files one more shard. The pilot is not in it.',
    'The Ring has been broken a thousand years. It can wait for your next hull.',
  ],
  victory:
    'Warden Null is silent. The Ring hears a pilot at its center. It begins to wake.',
  // Spoken as a stage of a sector run begins (docs/ROTEIRO.md "Falas de meio
  // de fase"), keyed by sector, then stage: the Wake at every third, where
  // each chapter's turn is said while it is happening; the others as noted.
  stage: {
    'debris-wake': {
      3: {
        speaker: 'wake',
        text: "Scrap this old shouldn't have running lights. Keep your eyes open.",
      },
    },
    'salvage-lanes': {
      3: {
        speaker: 'wake',
        text: 'Those convoys are on a timetable. Somebody is still dispatching them.',
      },
      // The Wake's people, once a chapter: what a loss would cost.
      4: {
        speaker: 'wake',
        text: 'Forty of us on this ship, pilot. All forty are watching your feed.',
      },
    },
    'prime-gate': {
      3: {
        speaker: 'wake',
        text: 'A garrison. For a gate nobody has used in a thousand years. Who are they expecting?',
      },
    },
    'furnace-drift': {
      3: {
        speaker: 'wake',
        text: "Every vent you close, our reactors climb. Whatever this place is, it's feeding us.",
      },
    },
    'crystal-choir': {
      3: {
        speaker: 'wake',
        text: "The seam is singing back. I don't like how much it sounds like an alarm.",
      },
      // The Wake's people, once a chapter: what a loss would cost.
      4: {
        speaker: 'wake',
        text: "Reactor crew says thank you. Mara hasn't slept in a week. Tonight she might.",
      },
    },
    'dense-core': {
      3: {
        speaker: 'wake',
        text: "The cracks answer when a machine dies. Pilot, I think we're the ones opening them.",
      },
    },
    // The archive is named here, two sectors before it matters.
    'assembly-graveyard': {
      2: {
        speaker: 'ring',
        text: 'Citizens stored: eleven million. Citizens restored: none. Order still open.',
      },
      3: {
        speaker: 'wake',
        text: "Same hull, same serial, again and again. It isn't building a fleet. It's repeating.",
      },
    },
    'quarantine-grid': {
      3: {
        speaker: 'wake',
        text: "These fences point inward. They weren't keeping us out. They were keeping it in.",
      },
      // The Wake's people, once a chapter: what a loss would cost.
      4: {
        speaker: 'wake',
        text: "The kids on deck three named your hull. I'm not telling you what.",
      },
    },
    'wardens-reach': {
      3: {
        speaker: 'wake',
        text: "Past this line our charts are blank. The signal isn't. It knows we're here.",
      },
    },
    'the-crucible': {
      3: {
        speaker: 'wake',
        text: "It has our hull plans, pilot. It's building Wakes. Finish this before one launches.",
      },
    },
  },
  // The truth told before the choice (PLAN.md, the campaign's ending, act
  // 1; approved 24/11, "Serve assim"): after Sovereign's last words these
  // play in order, one a shot, the Quarantine Grid's third-stage line played
  // again between the third and the fourth (core/cinematics.js
  // REVELATION_BEATS).
  revelation: [
    {
      speaker: 'ring',
      text: 'Citizens stored: eleven million. Citizens living: forty. All forty aboard the Wake.',
    },
    {
      speaker: 'wake',
      text: "It means us. We're the ones Continuance was built to keep.",
    },
    {
      speaker: 'wake',
      text: 'It took the living as material. The operators got us out and broke the Ring.',
    },
    {
      speaker: 'wake',
      text: 'The Wardens were the lock that kept it asleep. We broke them, one by one.',
    },
    {
      speaker: 'wake',
      text: 'We came for power, and kept going when it called. Now we know who we are.',
    },
  ],
  // The campaign's ending (docs/ROTEIRO.md, "A escolha"): after Sovereign
  // falls in ENDING_SECTOR and the truth is told (`revelation`) the pilot
  // picks one, by its `choice` and its `stakes` (what becomes of the Ring,
  // of the archive of its citizens and of the Wake); its `lines` open the
  // shots of its answer (core/cinematics.js endingBeats) and its `epitaph`
  // stands under the final card's title.
  ending: {
    severance: {
      title: 'Severance',
      choice: 'Cut the core loose. The Field goes quiet. The archive sleeps.',
      stakes: {
        ring: 'Goes dark. Nothing is rebuilt again.',
        archive: 'Every citizen it holds sleeps. None is restored.',
        wake: 'Takes the power it came for and goes home.',
      },
      epitaph:
        'The Ring is dark. Its citizens are at rest. The Wake went home.',
      lines: [
        {
          speaker: 'ring',
          text: 'Continuance: closed. Citizens: at rest. Thank you for counting us.',
        },
        { speaker: 'wake', text: 'Lights are steady. All of them. Come home.' },
      ],
    },
    stewardship: {
      title: 'Stewardship',
      choice: 'Keep the Ring awake, under watch. Yours.',
      stakes: {
        ring: 'Stays awake and rebuilds, on your orders.',
        archive: 'Kept open. One day, perhaps, restored.',
        wake: 'Stays to stand watch. Nobody goes home.',
      },
      epitaph: 'The Ring is awake, and watched. The Wake keeps the count.',
      lines: [
        {
          speaker: 'ring',
          text: 'Continuance: supervised. Operator logged. Sectors relighting: nine. Then more.',
        },
        {
          speaker: 'wake',
          text: 'So we stay. Somebody has to keep count. Might as well be us.',
        },
      ],
    },
  },
});

/** The sector whose win opens the ending's choice. */
export const ENDING_SECTOR = 'the-crucible';
