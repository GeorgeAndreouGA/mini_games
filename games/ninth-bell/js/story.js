// The story: who says what, and who fights whom. 'who' is a fighter id, or ''
// for the narrator.

export const PROLOGUE = [
  ['', 'Nine bells hang over Cinderhold. While all nine ring at dusk, the Ash King sleeps beneath them.'],
  ['', 'One autumn night, only eight rang.'],
  ['', 'The Keep blamed its youngest warden, and cast him out.'],
  ['', 'That was a year ago. Now ash is falling on the roads again.']
];

export const CHAPTERS = [
  {
    title: 'THE EXILE RETURNS', hero: 'kael', stage: 'keep',
    fights: [
      {
        vs: 'brakka', stage: 'keep', level: 'easy',
        intro: [
          ['kael', 'One year. The gate looks smaller.'],
          ['brakka', 'Turn around, ember boy. The Captain says you broke the ninth bell.'],
          ['kael', 'The Captain says a lot of things. Stand aside, smith.'],
          ['brakka', 'Make me.']
        ],
        outro: [
          ['brakka', 'Hm. You hit like someone with nothing to hide.'],
          ['brakka', 'A huntress from the north has been asking about the bell. Find her before the Captain does.']
        ]
      },
      {
        vs: 'nyra', stage: 'pass', level: 'easy',
        intro: [
          ['nyra', 'Ash follows you, warden.'],
          ['kael', 'I follow it. Somebody took the bell’s tongue, and I mean to know who.'],
          ['nyra', 'My mirror does not trust fire. Show me yours.']
        ],
        outro: [
          ['nyra', 'Your heat is clean. You are not the one.'],
          ['nyra', 'The thief passed south, through the Lantern Market. Rest here. I will go.']
        ]
      }
    ]
  },
  {
    title: 'COLD TRAIL', hero: 'nyra', stage: 'market',
    fights: [
      {
        vs: 'vex', stage: 'market', level: 'normal',
        intro: [
          ['nyra', 'A tongue of old bronze, heavy as a child. You sold it.'],
          ['vex', 'I sell lots of things. Be specific.'],
          ['nyra', 'The one that is killing my people.'],
          ['vex', '...Specific enough to run. Or to shut you up.']
        ],
        outro: [
          ['vex', 'Fine! A man in a captain’s cloak paid for it. Gold up front. I didn’t ask.'],
          ['nyra', 'You will ask now.']
        ]
      },
      {
        vs: 'maris', stage: 'shrine', level: 'normal',
        intro: [
          ['maris', 'Nobody crosses the water. Not since it rose.'],
          ['nyra', 'I am following a captain who came this way by night.'],
          ['maris', 'Then you are his friend, and my shrine has drowned enough of those.']
        ],
        outro: [
          ['maris', 'He rowed over my sisters’ graves with something wrapped in sacking.'],
          ['maris', 'Toward the old forge. Go. The tide will keep your back.']
        ]
      }
    ]
  },
  {
    title: 'THE THIEF’S DEBT', hero: 'vex', stage: 'forge',
    fights: [
      {
        vs: 'brakka', stage: 'forge', level: 'normal',
        intro: [
          ['brakka', 'My own furnace, cold. And a little thief poking through it.'],
          ['vex', 'I came to steal it back! The bronze. The captain’s hiding it here.'],
          ['brakka', 'You. You were the one who took it.'],
          ['vex', 'Is this a bad time to say yes?']
        ],
        outro: [
          ['brakka', 'The sacking is here. Empty. He melted it down in MY fire.'],
          ['brakka', 'I can cast a new tongue. You will carry it up to the belfry. That is your debt.']
        ]
      },
      {
        vs: 'nyra', stage: 'pass', level: 'normal', variant: 2,
        intro: [
          ['vex', 'Snowflake? You’re a long way off the road. And your eyes are... orange.'],
          ['nyra', 'Give it to the King.'],
          ['vex', 'Right. Ash got in. Sorry in advance.']
        ],
        outro: [
          ['nyra', '...Where am I? I heard him. He is nearly awake.'],
          ['vex', 'Then run faster than I do. That’s a high bar.']
        ]
      }
    ]
  },
  {
    title: 'THE KEEPER', hero: 'oru', stage: 'bells',
    fights: [
      {
        vs: 'maris', stage: 'shrine', level: 'hard', variant: 2,
        intro: [
          ['oru', 'Child of the water. You have listened to the wrong voice.'],
          ['maris', 'He says he can give my sisters back.'],
          ['oru', 'Ash gives nothing back. Let an old man wake you.']
        ],
        outro: [
          ['maris', 'I saw them. In the smoke. They were screaming.'],
          ['oru', 'Then ring with us, and let them rest.']
        ]
      },
      {
        vs: 'kael', stage: 'bells', level: 'hard',
        intro: [
          ['kael', 'Master Oru. You let them send me away.'],
          ['oru', 'I did. I was afraid of your fire. An old man’s mistake.'],
          ['oru', 'Before you face the King, show me it burns for someone besides you.']
        ],
        outro: [
          ['oru', 'Enough. Yes. That is a warden’s flame.'],
          ['oru', 'Serrik holds the gate below, with the Keep’s guard and the King’s promise.']
        ]
      }
    ]
  },
  {
    title: 'BROKEN IRON', hero: 'brakka', stage: 'keep',
    fights: [
      {
        vs: 'serrik', stage: 'keep', level: 'hard',
        intro: [
          ['serrik', 'Smith. Set down that bronze and kneel, or be slag.'],
          ['brakka', 'I made your sword, Captain.'],
          ['serrik', 'Then you know how well it cuts.'],
          ['brakka', 'I know where it breaks.']
        ],
        outro: [
          ['serrik', 'You fools. A sleeping king rewards no one. A waking one...'],
          ['brakka', 'Run along and collect, then. I have a bell to hang.']
        ]
      }
    ]
  },
  {
    title: 'THE NINTH BELL', hero: 'kael', stage: 'throne',
    fights: [
      {
        vs: 'serrik', stage: 'throne', level: 'hard', variant: 2,
        intro: [
          ['kael', 'You signed my exile.'],
          ['serrik', 'And the King signed my crown. Look at me now, boy.'],
          ['kael', 'I see a man made of somebody else’s ash.']
        ],
        outro: [
          ['serrik', 'He... promised me... the Keep...'],
          ['', 'The throne behind him splits open. Something very old stands up.']
        ]
      },
      {
        vs: 'morvath', stage: 'throne', level: 'hard', hp: 0.86,
        intro: [
          ['morvath', 'Eight bells. Such a small, thin sound.'],
          ['kael', 'Brakka is hanging the ninth.'],
          ['morvath', 'Then you have only to live until dusk. How long can a candle last?'],
          ['kael', 'Long enough.']
        ],
        outro: [
          ['morvath', 'That... noise...'],
          ['', 'At dusk, for the first time in a year, nine bells rang over Cinderhold.'],
          ['oru', 'Welcome home, warden.'],
          ['', 'THE END. Morvath can now be chosen in every mode.']
        ]
      }
    ]
  }
];

export const ENDINGS = {
  kael: 'Kael rang the ninth bell himself at dusk, every dusk, and nobody dared tell him it was someone else’s turn.',
  nyra: 'The snow fell white over the northern clans again. Nyra broke her mirror. She no longer needed to watch.',
  brakka: 'Brakka cast a tenth bell, just in case, and hung it over his own front door.',
  vex: 'Vex gave back everything worth carrying. Mostly.',
  oru: 'For the first time in sixty winters, Oru slept through the night.',
  maris: 'The water went down by inches. In spring the shrine stood dry, and she swept it alone, singing.',
  serrik: 'Serrik sat on the Ash King’s throne at last, and found it very cold.',
  morvath: 'After that night there were no more bells.'
};

// The order an arcade ladder runs: the rest shuffled, then these two.
export const ARCADE_LAST = ['serrik', 'morvath'];
