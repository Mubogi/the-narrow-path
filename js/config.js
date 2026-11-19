/* The Narrow Path: Stand Firm in the Storm
 * config.js — every tunable number and every piece of content lives here.
 * Pure data module: no DOM, no rendering, no game logic.
 */
(function (global) {
  'use strict';

  const TUNING = {
    totalNodes: 30,

    start: { oil: 64, truth: 28, endurance: 42, fellowship: 30, compromise: 0 },
    max: { oil: 100, truth: 100, endurance: 100, fellowship: 100, compromise: 100 },

    // Real-time devotion drain (oil per second at 1x, before modifiers).
    oilDrainPerSecond: 0.40,
    oilDrainPerNode: 8.0,
    // Compromise smothers the lamp; fellowship and endurance slow the burn.
    compromiseDrainFactor: 0.006,
    fellowshipDrainRelief: 0.0028,
    enduranceDrainRelief: 0.0025,

    lowOilWarning: 25,
    stumbleOil: 4,

    // Gradient decay: the fuller a meter, the faster it slips away.
    truthDecayBase: 1.2, truthDecayGradient: 16,
    fellowshipDecayBase: 1.8, fellowshipDecayGradient: 5.0,
    enduranceDecayBase: 0.8, enduranceDecayGradient: 3.2,

    focusSlots: 2,
    fellowshipBonusSlotAt: 60,

    stormDrainMultiplier: 1.75,
    midnightDrainMultiplier: 2.4,

    // Truth thresholds for the discernment hint on trial options.
    hintTruthThreshold: 52,
    // Compromise at which the run ends.
    lukewarmAt: 100,

    // Dull discernment lets compromise in without a fight.
    lowTruth: 40,
    lowTruthCompromisePerNode: 7.5,
    // Trials are weighed through your discernment; a dim lamp misreads them.
    discernMin: 0.35,
    discernDimBelow: 0.62,
    // Midnight burns stored Scripture: thin Truth multiplies dark-hour oil cost.
    darkTruthOilPenalty: 0.3,

    scoreWeights: { truth: 3.0, endurance: 2.4, fellowship: 1.9, oil: 1.5, compromise: -3.6 },
  };

  const SEASONS = [
    {
      id: 'peace', name: 'Season of Peace', range: [0, 5],
      verse: 'Psalm 23:2-3 — He makes me lie down in green pastures.',
      blurb: 'Still water, open road. Build the habits that will hold you later.',
      drain: 1.0, ground: ['#4f7d4a', '#3d6a3c'], sky: ['#7fa8c9', '#cfe3ee'], fog: 0.0,
    },
    {
      id: 'distraction', name: 'Season of Distraction', range: [6, 11],
      verse: 'Luke 10:41-42 — Only one thing is necessary.',
      blurb: 'The road fills with noise, hurry, and good things that are not the best thing.',
      drain: 1.35, ground: ['#6b7c46', '#556b3d'], sky: ['#b7a06a', '#e8d7a8'], fog: 0.05,
    },
    {
      id: 'falseTeaching', name: 'Season of False Teaching', range: [12, 18],
      verse: '2 Timothy 4:3-4 — Itching ears and turned-away hearts.',
      blurb: 'Teachers with soft words and sharp hooks walk the same road as you.',
      drain: 1.6, ground: ['#6d5a52', '#564744'], sky: ['#8d6a72', '#d3a79a'], fog: 0.1,
    },
    {
      id: 'pressure', name: 'Season of Pressure & Testing', range: [19, 24],
      verse: 'James 1:2-4 — The testing of your faith produces steadfastness.',
      blurb: 'Mockery, loss, delay. The road narrows and the crowd thins.',
      drain: 1.95, ground: ['#5a4a3f', '#443a34'], sky: ['#6a5560', '#b58c7c'], fog: 0.18,
    },
    {
      id: 'midnight', name: 'Midnight Watch', range: [25, 29],
      verse: 'Matthew 25:6 — At midnight the cry came: Here is the bridegroom!',
      blurb: 'Darkness over the whole road. Only stored oil and rooted Scripture carry you.',
      drain: 3.4, ground: ['#243046', '#1a2333'], sky: ['#0b1120', '#25304d'], fog: 0.55,
    },
  ];

  const PATH = [
    { id: 0, type: 'start', title: 'The Narrow Gate', ref: 'Matthew 7:13-14',
      text: 'You pass through the narrow gate. Few find it, and the road ahead is long.' },
    { id: 1, type: 'path', title: 'Quiet Morning Road', ref: 'Psalm 5:3',
      text: 'Morning stillness. A good hour to be found waiting on God.' },
    { id: 2, type: 'altar', title: 'Weathered Prayer Altar', ref: 'Matthew 6:6',
      text: 'An old altar of stone. Others have knelt here before you.' },
    { id: 3, type: 'camp', title: 'Pilgrim Camp at First Light', ref: 'Hebrews 10:25',
      text: 'Three pilgrims share bread and a psalm. One of them is limping.' },
    { id: 4, type: 'path', title: 'Orchard Road', ref: 'Galatians 5:22-23',
      text: 'Fruit trees line the road. What grows slowly is sweetest.' },
    { id: 5, type: 'altar', title: 'Altar Under the Oak', ref: 'Jeremiah 17:8',
      text: 'A stream runs past the roots. The tree does not fear the heat.' },

    { id: 6, type: 'crossroads', title: 'The Market Crossroad', ref: '1 John 2:15-17',
      text: 'A market town. Every stall shouts that its road is faster.', trial: 'market' },
    { id: 7, type: 'path', title: 'The Wide, Smooth Road', ref: 'Proverbs 14:12',
      text: 'A broad road runs beside yours. It is downhill, lit, and crowded.' },
    { id: 8, type: 'camp', title: 'Camp of the Hurried', ref: 'Mark 6:31',
      text: 'Pilgrims here compare progress instead of praying. Some are exhausted.', encounter: 'joyful' },
    { id: 9, type: 'crossroads', title: 'The Flattering Teacher', ref: '2 Timothy 4:3',
      text: 'A travelling teacher speaks of increase with no cross in sight.', trial: 'flattery' },
    { id: 10, type: 'altar', title: 'Altar of the Interrupted', ref: 'Luke 10:39-42',
      text: 'Martha\u2019s altar: busy hands, still heart? Or busy heart, still hands?' },
    { id: 11, type: 'path', title: 'Bell Tower Bend', ref: 'Colossians 4:5',
      text: 'Bells mark hours you did not plan. Time is being spent, not saved.' },

    { id: 12, type: 'crossroads', title: 'Teacher of Half-Truths', ref: 'Acts 17:11',
      text: 'A gentle voice quotes Scripture, then adds one small extra word.', trial: 'halfTruth' },
    { id: 13, type: 'path', title: 'The Offense Trail', ref: 'Matthew 18:21-22',
      text: 'A pilgrim you trusted turned back and spoke against you.' },
    { id: 14, type: 'crossroads', title: 'The Unforgiveness Fork', ref: 'Ephesians 4:31-32',
      text: 'Bitterness offers you a lighter pack and a sharper tongue.', trial: 'offense' },
    { id: 15, type: 'camp', title: 'Camp of the Wounded', ref: '2 Corinthians 1:3-4',
      text: 'Believers here carry wounds and questions. Some need only a listener.', encounter: 'limping' },
    { id: 16, type: 'altar', title: 'Altar of Tears', ref: 'Psalm 56:8',
      text: 'Tears are counted here. Nothing offered is wasted.' },
    { id: 17, type: 'crossroads', title: 'The Silent Crowd', ref: 'Acts 4:19-20',
      text: 'A crowd presses you to stay quiet about what you know to be true.', trial: 'silence' },
    { id: 18, type: 'storm', title: 'First Storm: Fear on the Road', ref: '2 Timothy 1:7',
      text: 'Rumours of collapse roll in with the clouds. Fear sells faster than faith.',
      trial: 'fear', storm: { name: 'Gathering Storm', nodes: 2, drain: 2.4 } },

    { id: 19, type: 'crossroads', title: 'The Comfortable Compromise', ref: 'Revelation 3:15-16',
      text: 'A deal is offered: keep your faith, just keep it quiet and convenient.', trial: 'compromise' },
    { id: 20, type: 'path', title: 'The Long Delay', ref: 'Hebrews 10:36',
      text: 'The road climbs. Nothing you pray seems to change today.' },
    { id: 21, type: 'camp', title: 'Camp of the Faint', ref: 'Isaiah 40:31',
      text: 'Two pilgrims sit by a cold fire, certain they were forgotten.', encounter: 'doubting' },
    { id: 22, type: 'altar', title: 'Altar in the Rain', ref: 'Psalm 42:7',
      text: 'Deep calls to deep. The altar is wet, and so is your face.' },
    { id: 23, type: 'crossroads', title: 'The Mockers\u2019 Bridge', ref: '1 Peter 4:14',
      text: 'Mockery waits on the bridge. It is loudest when you are tired.', trial: 'mockery' },
    { id: 24, type: 'storm', title: 'Great Storm: The Narrow Path', ref: 'Matthew 7:14',
      text: 'Wind tears at the road. The narrow way is narrower than you remembered.',
      trial: 'stormTrial', storm: { name: 'Great Storm', nodes: 3, drain: 2.8 } },

    { id: 25, type: 'midnight', title: 'Midnight Falls', ref: 'Matthew 25:6',
      text: 'The cry comes at midnight. Darkness covers the whole road.', trial: 'midnightTrial' },
    { id: 26, type: 'midnight', title: 'The Dark Mile', ref: 'Psalm 119:105',
      text: 'Your lamp gives light for one step only. One step is enough.' },
    { id: 27, type: 'altar', title: 'Hidden Altar in the Dark', ref: 'Matthew 6:6',
      text: 'You find it by memory, not by sight. It was here all along.', encounter: 'confused' },
    { id: 28, type: 'midnight', title: 'The Last Watch', ref: 'Mark 13:35-37',
      text: 'The hardest hour is the one just before dawn.', trial: 'lastWatch' },
    { id: 29, type: 'gate', title: 'The Open Gate', ref: 'Matthew 25:10',
      text: 'Light spills across the road. The door is still open.' },
  ];

  const NODE_BY_ID = PATH.reduce(function (acc, n) { acc[n.id] = n; return acc; }, {});

  const NODE_ACTIONS = {
    start: ['secretPlace', 'scripture', 'fellowship'],
    path: ['secretPlace', 'scripture', 'fasting', 'fellowship', 'rest'],
    altar: ['secretPlace', 'scripture', 'fasting', 'rest'],
    camp: ['fellowship', 'scripture', 'rest', 'secretPlace'],
    crossroads: ['scripture', 'secretPlace', 'testTeaching', 'fellowship'],
    storm: ['secretPlace', 'scripture', 'fasting'],
    midnight: ['secretPlace', 'scripture', 'fasting'],
    gate: ['secretPlace', 'scripture', 'fellowship'],
  };

  const ACTIONS = {
    secretPlace: {
      name: 'Secret Place Prayer', icon: 'prayer', cost: 1,
      effects: { oil: 19, endurance: 2, compromise: -3 },
      verse: 'Matthew 6:6 — Pray to your Father who is in secret.',
    },
    scripture: {
      name: 'Meditate on Scripture', icon: 'book', cost: 1,
      effects: { truth: 14, oil: 4, compromise: -2 },
      verse: 'Psalm 119:11 — I have stored up your word in my heart.',
    },
    fasting: {
      name: 'Fast and Wait', icon: 'fast', cost: 1,
      effects: { oil: 10, endurance: 6, truth: 4, compromise: -4 },
      verse: 'Matthew 6:17-18 — When you fast, your Father sees in secret.',
    },
    fellowship: {
      name: 'Pray with Believers', icon: 'people', cost: 1,
      effects: { fellowship: 14, endurance: 5, compromise: -2, oil: 1 },
      verse: 'Hebrews 10:25 — Encouraging one another all the more.',
    },
    testTeaching: {
      name: 'Test a Teaching', icon: 'scales', cost: 1,
      effects: { truth: 8, endurance: 3, compromise: -3 },
      verse: '1 John 4:1 — Test the spirits to see whether they are from God.',
    },
    rest: {
      name: 'Rest in Stillness', icon: 'rest', cost: 1,
      effects: { oil: 7, endurance: 5, compromise: 1 },
      verse: 'Psalm 46:10 — Be still, and know that I am God.',
    },
  };

  /* Discernment trials.
   * Every option: label, detail (the voice in your head), good (aligned with Scripture),
   * cost ('cheap'|'costly'|'rash' — obedience usually costs something),
   * effects, popup, insight (the Scripture principle revealed after choosing).
   */
  const TRIALS = {
    market: {
      title: 'The Market Crossroad', ref: '1 John 2:15-17',
      scene: 'A merchant with a bright smile blocks the narrow road. "Everyone takes the wide road. It is paved, lit and safe. Why make your journey so hard?" Behind him a shortcut is advertised: three milestones skipped, no cost at all.',
      options: [
        { label: 'Ask what the shortcut actually costs', detail: '"Nothing is free, friend. What am I signing?"',
          good: true, cost: 'steady', effects: { truth: 9, compromise: -4, endurance: 3 },
          popup: 'Discernment Sharp!',
          insight: 'Proverbs 14:15 \u2014 The prudent gives thought to his steps. The wide road always hides its bill in the fine print.' },
        { label: 'Take the shortcut \u2014 time is short', detail: '"God wants me effective, not exhausted."',
          good: false, cost: 'rash', effects: { compromise: 14, truth: -6, oil: -6, endurance: -4 },
          popup: 'Compromise +14',
          insight: 'Proverbs 14:12 \u2014 There is a way that seems right to a man, but its end is death. Efficiency is not faithfulness.' },
        { label: 'Say nothing and keep walking', detail: 'No argument. Just go.',
          good: false, cost: 'steady', effects: { truth: 1, endurance: 2, oil: -1 },
          popup: 'Question left unanswered',
          insight: '1 Peter 3:15 \u2014 Always be prepared to give a reason. Silence is not sin, but the question stays in your chest.' },
        { label: 'Test the shortcut against Scripture out loud', detail: '"Show me where the Word promises a road without a cross."',
          good: true, cost: 'costly', effects: { truth: 12, endurance: 6, fellowship: 4, oil: -3 },
          popup: 'Rooted in the Word',
          insight: 'Acts 17:11 \u2014 The Bereans examined the Scriptures daily. Testing in the open strengthens the pilgrims behind you.' },
      ],
    },

    flattery: {
      title: 'The Flattering Teacher', ref: '2 Timothy 4:3',
      scene: 'A well-dressed teacher draws a crowd. "God wants you rich, comfortable and admired. Any suffering in your life is simply unbelief. Sow into this ministry and the storm will pass you by." The crowd nods. One young pilgrim looks at you to see what you will do.',
      options: [
        { label: 'Ask where the cross is in his message', detail: '"Where is repentance? Where is the cross?"',
          good: true, cost: 'costly', effects: { truth: 13, endurance: 6, compromise: -5, fellowship: 5, oil: -2 },
          popup: 'Discernment Sharp!',
          insight: '2 Timothy 4:3 \u2014 Teachers accumulate to suit itching ears. A gospel without a cross is not the gospel; it is a product.' },
        { label: 'Sow a gift \u2014 maybe God is in this', detail: '"If it works, it must be God."',
          good: false, cost: 'rash', effects: { compromise: 16, truth: -8, oil: -4 },
          popup: 'Compromise +16',
          insight: '2 Corinthians 11:14 \u2014 Even Satan disguises himself as an angel of light. Results are not a reliable test of truth.' },
        { label: 'Leave quietly and pray for the crowd', detail: 'No argument. Just intercession.',
          good: true, cost: 'steady', effects: { truth: 6, oil: 3, fellowship: 3, endurance: 2 },
          popup: 'Quiet faithfulness',
          insight: 'Jude 22-23 \u2014 Have mercy on those who doubt. Sometimes prayer does what debate cannot.' },
        { label: 'Confront him publicly and loudly', detail: '"False prophet! Wolf!"',
          good: false, cost: 'rash', effects: { truth: 4, fellowship: -9, endurance: -3, oil: -4 },
          popup: 'Zeal without gentleness',
          insight: '2 Timothy 2:24-25 \u2014 The Lord\u2019s servant must be gentle, correcting with patience. Right content with wrong posture still wounds the flock.' },
      ],
    },

    halfTruth: {
      title: 'Teacher of Half-Truths', ref: 'Acts 17:11',
      scene: '"God is love," she says, "and love never confronts. So let us not talk about sin \u2014 that is unloving. Grace means never naming what is wrong." Half of it lands like honey. The other half is simply missing.',
      options: [
        { label: 'Name the missing half: grace and truth together', detail: '"Grace and truth came through Jesus Christ \u2014 both."',
          good: true, cost: 'costly', effects: { truth: 14, endurance: 5, compromise: -4, oil: -2 },
          popup: 'Half-truth exposed',
          insight: 'John 1:14 \u2014 Full of grace and truth. A half-truth about God\u2019s character is a whole lie about His character.' },
        { label: 'Agree \u2014 confrontation feels harsh', detail: '"Love should never make anyone uncomfortable."',
          good: false, cost: 'rash', effects: { compromise: 13, truth: -9, endurance: -3 },
          popup: 'Compromise +13',
          insight: 'Hebrews 12:6 \u2014 The Lord disciplines the one He loves. Love that never names sin is not the love of Scripture.' },
        { label: 'Search the Scriptures with her, side by side', detail: '"Let us read it together and see."',
          good: true, cost: 'steady', effects: { truth: 10, fellowship: 6, endurance: 3, oil: -1 },
          popup: 'Word-rooted',
          insight: 'Acts 17:11 \u2014 Together, in the text. The strongest correction is not your opinion but the open Bible.' },
        { label: 'Walk away \u2014 not your problem', detail: 'You have your own road.',
          good: false, cost: 'steady', effects: { truth: -2, fellowship: -3, oil: 1 },
          popup: 'Detached',
          insight: 'Galatians 6:1 \u2014 Restore in a spirit of gentleness. Distance protects you, but it leaves a sister uncorrected.' },
      ],
    },

    offense: {
      title: 'The Unforgiveness Fork', ref: 'Ephesians 4:31-32',
      scene: 'The pilgrim who abandoned you in the storm now sits by the road, injured. Bitterness whispers: "You owe nothing. Let them feel what you felt. Carry the grudge \u2014 it is lighter than forgiveness."',
      options: [
        { label: 'Forgive and help them to the next camp', detail: 'Bind the wound. Say nothing about repayment.',
          good: true, cost: 'costly', effects: { fellowship: 14, endurance: 9, oil: 4, compromise: -5, truth: 4 },
          popup: 'Compromise Avoided',
          insight: 'Matthew 18:22 \u2014 Seventy times seven. Forgiveness is not amnesia; it is a decision to stop collecting a debt.' },
        { label: 'Help them, but keep a careful distance', detail: '"I will be kind. I will not trust."',
          good: false, cost: 'steady', effects: { fellowship: 4, endurance: 2, compromise: 4, oil: -1 },
          popup: 'Half-forgiven',
          insight: 'Colossians 3:13 \u2014 Forgive as the Lord forgave you. Kindness with a ledger still keeps you in the debtor\u2019s seat.' },
        { label: 'Pass by and pray only for yourself', detail: '"They hurt me. I need to protect my peace."',
          good: false, cost: 'rash', effects: { compromise: 12, truth: -5, fellowship: -8, oil: -3 },
          popup: 'Compromise +12',
          insight: 'Matthew 6:14-15 \u2014 If you do not forgive others, your Father will not forgive you. Bitterness dims the lamp faster than any storm.' },
        { label: 'Speak the truth, then forgive', detail: '"What you did hurt me. I release you anyway."',
          good: true, cost: 'costly', effects: { fellowship: 10, endurance: 7, truth: 6, oil: 2, compromise: -4 },
          popup: 'Reconciled in truth',
          insight: 'Ephesians 4:15 \u2014 Truth in love. Honest words plus open hands is the shape of real reconciliation.' },
      ],
    },

    silence: {
      title: 'The Silent Crowd', ref: 'Acts 4:19-20',
      scene: 'A crowd corners you at the checkpoint. "We like you. Just do not bring your convictions here. Keep it private. A little silence never hurt anyone." The pressure is not violence \u2014 it is belonging, priced at your witness.',
      options: [
        { label: 'Speak gently and clearly anyway', detail: '"I cannot be silent about what I have seen."',
          good: true, cost: 'costly', effects: { truth: 12, endurance: 9, fellowship: -4, oil: -3 },
          popup: 'Steadfast!',
          insight: 'Acts 4:20 \u2014 We cannot but speak of what we have seen and heard. Costly speech is a form of worship.' },
        { label: 'Go along to keep the peace', detail: '"Faith is personal. I will keep it to myself."',
          good: false, cost: 'rash', effects: { compromise: 15, truth: -7, endurance: -6, oil: -3 },
          popup: 'Compromise +15',
          insight: 'Luke 9:26 \u2014 Whoever is ashamed of me, of him will the Son of Man be ashamed. Silence bought with approval is never free.' },
        { label: 'Find the one listening person and speak to them', detail: 'Skip the crowd. Disciple the one.',
          good: true, cost: 'steady', effects: { truth: 8, fellowship: 8, endurance: 4, oil: 1 },
          popup: 'Wise as a serpent',
          insight: 'Matthew 10:16 \u2014 Wise as serpents, innocent as doves. You do not owe every crowd a debate; you owe every listener the truth.' },
        { label: 'Argue until they agree', detail: 'Win the argument at any cost.',
          good: false, cost: 'rash', effects: { truth: 3, fellowship: -10, endurance: -4, oil: -5 },
          popup: 'Zeal without wisdom',
          insight: 'Proverbs 15:1 \u2014 A harsh word stirs up anger. Being right is not the same as being faithful in the moment.' },
      ],
    },

    fear: {
      title: 'Fear on the Road', ref: '2 Timothy 1:7',
      scene: 'Storm clouds swallow the horizon. Rumours run down the road: "Everything is collapsing. Store up. Hide. Trust no one." The wind is real. So is the fear being sold with it.',
      options: [
        { label: 'Pray aloud and steady the others', detail: '"God has not given us a spirit of fear."',
          good: true, cost: 'costly', effects: { endurance: 12, fellowship: 9, oil: 5, truth: 4 },
          popup: 'Courage restored',
          insight: '2 Timothy 1:7 \u2014 Power, love and a sound mind. Courage is contagious when it is spoken out loud.' },
        { label: 'Stockpile and pull back alone', detail: '"Every man for himself now."',
          good: false, cost: 'rash', effects: { compromise: 10, fellowship: -10, endurance: -6, oil: -5 },
          popup: 'Isolation',
          insight: 'Hebrews 10:25 \u2014 Do not neglect meeting together. Fear isolates first, and isolation finishes the job.' },
        { label: 'Check the rumours before believing them', detail: '"Where did you hear this? Let us verify."',
          good: true, cost: 'steady', effects: { truth: 9, endurance: 4, oil: 1 },
          popup: 'Discernment Sharp!',
          insight: 'Proverbs 18:17 \u2014 The first to speak seems right until another examines him. Panic spreads by unexamined report.' },
        { label: 'Repeat the rumour to warn others', detail: 'Better safe than sorry.',
          good: false, cost: 'rash', effects: { compromise: 8, fellowship: -4, truth: -4, endurance: -3 },
          popup: 'Fear multiplied',
          insight: 'Proverbs 26:20 \u2014 Without a whisperer, quarrels cease. Passing on fear makes you its delivery system.' },
      ],
    },

    compromise: {
      title: 'The Comfortable Compromise', ref: 'Revelation 3:15-16',
      scene: 'A well-meaning friend offers a deal: "Keep your faith \u2014 just keep it private, convenient and non-controversial. Come to the meetings, skip the cost. Nobody will know the difference."',
      options: [
        { label: 'Refuse the deal and name the cost', detail: '"I would rather be faithful than comfortable."',
          good: true, cost: 'costly', effects: { endurance: 12, truth: 8, compromise: -8, fellowship: -3, oil: -2 },
          popup: 'Compromise Avoided',
          insight: 'Revelation 3:16 \u2014 Lukewarm is not safe; it is nauseating. Comfort purchased with obedience is the most expensive thing you can buy.' },
        { label: 'Accept \u2014 faith can stay private', detail: '"God knows my heart."',
          good: false, cost: 'rash', effects: { compromise: 20, truth: -9, endurance: -8, oil: -6 },
          popup: 'Lukewarm +20',
          insight: 'Matthew 10:33 \u2014 Whoever denies me before men, I will deny before my Father. Private faith becomes no faith under pressure.' },
        { label: 'Counter-offer: open faith, gently lived', detail: '"I will not hide it. I will not weaponise it."',
          good: true, cost: 'steady', effects: { endurance: 7, truth: 5, fellowship: 5, compromise: -3, oil: 1 },
          popup: 'Steady witness',
          insight: 'Colossians 4:6 \u2014 Speech seasoned with salt. Visible faith does not need to be loud to be clear.' },
        { label: 'Say yes now, decide later', detail: 'Delay the cost.',
          good: false, cost: 'steady', effects: { compromise: 10, endurance: -4, oil: -2 },
          popup: 'Compromise +10',
          insight: 'James 4:17 \u2014 Whoever knows the right thing and does not do it, sins. Delay is a decision with interest.' },
      ],
    },

    mockery: {
      title: 'The Mockers\u2019 Bridge', ref: '1 Peter 4:14',
      scene: 'On the narrow bridge a group of mockers laugh at your lamp, your prayers, your hope. "Still carrying that? Still talking to the sky?" They are loudest exactly where the bridge is narrowest.',
      options: [
        { label: 'Rejoice quietly and keep walking', detail: '"Blessed are you when others revile you."',
          good: true, cost: 'costly', effects: { endurance: 13, oil: 4, truth: 5, compromise: -4 },
          popup: 'Steadfast!',
          insight: 'Matthew 5:11-12 \u2014 Rejoice and be glad. Mockery is the world testifying that your light is actually visible.' },
        { label: 'Answer with a sharp insult', detail: 'Give them what they gave you.',
          good: false, cost: 'rash', effects: { endurance: -6, oil: -5, truth: -3, fellowship: -2 },
          popup: 'Returned fire',
          insight: '1 Peter 2:23 \u2014 He did not revile in return. Trading insults hands them the lamp they were trying to blow out.' },
        { label: 'Pray for them as you pass', detail: 'Silent intercession, steady feet.',
          good: true, cost: 'steady', effects: { endurance: 8, oil: 3, fellowship: 3, compromise: -2 },
          popup: 'Lamp steady',
          insight: 'Luke 23:34 \u2014 Father, forgive them. Prayer on the bridge turns mockery into a place of intercession.' },
        { label: 'Hide the lamp so they stop', detail: 'Draw the light in. Blend in.',
          good: false, cost: 'rash', effects: { compromise: 11, truth: -6, oil: -2, endurance: -4 },
          popup: 'Compromise +11',
          insight: 'Matthew 5:15 \u2014 No one lights a lamp and puts it under a basket. A hidden lamp is a lamp already going out.' },
      ],
    },

    stormTrial: {
      title: 'The Great Storm', ref: 'Matthew 7:14',
      scene: 'The storm hits the narrowest stretch. Rain blinds you, the road washes out, and every voice screams to turn back. Your lamp is all you have \u2014 and what you have stored in it.',
      options: [
        { label: 'Stand still, shield the lamp, pray', detail: 'Do not move. Guard the flame.',
          good: true, cost: 'costly', effects: { endurance: 14, oil: 6, truth: 4 },
          popup: 'Stood firm!',
          insight: 'Exodus 14:14 \u2014 The Lord will fight for you; you need only be still. In a storm, stillness is a strategy.' },
        { label: 'Run for the wide road', detail: 'Any shelter will do.',
          good: false, cost: 'rash', effects: { compromise: 16, oil: -14, endurance: -10, truth: -6 },
          popup: 'Stumbled!',
          insight: 'Matthew 7:13 \u2014 The wide road is broad, but it leads away. Running from the storm often runs into the dark.' },
        { label: 'Quote Scripture aloud into the wind', detail: '"Your word is a lamp to my feet."',
          good: true, cost: 'costly', effects: { truth: 12, endurance: 10, oil: 4, fellowship: 3 },
          popup: 'Rooted in the Word',
          insight: 'Psalm 119:105 \u2014 A lamp to my feet. The verse you memorised in peace becomes the path you walk in the storm.' },
        { label: 'Follow the loudest voice to safety', detail: 'Someone must know the way.',
          good: false, cost: 'steady', effects: { compromise: 9, endurance: -5, oil: -7, truth: -4 },
          popup: 'Led astray',
          insight: 'John 10:5 \u2014 A stranger\u2019s voice they will not follow. Volume is not authority in a storm.' },
      ],
    },

    midnightTrial: {
      title: 'Midnight Falls', ref: 'Matthew 25:6',
      scene: 'The cry comes at midnight. Darkness covers the whole road. Some pilgrims have oil and no light; some have light and no oil. What you stored before this hour is all you will have.',
      options: [
        { label: 'Trim the lamp and wait for the bridegroom', detail: 'Steady the flame. Watch.',
          good: true, cost: 'costly', effects: { endurance: 12, oil: 8, truth: 6, compromise: -4 },
          popup: 'Watchful',
          insight: 'Matthew 25:4 \u2014 The wise took flasks of oil with their lamps. Preparation is invisible until midnight makes it visible.' },
        { label: 'Beg oil from the wise', detail: '"Give me some of yours."',
          good: false, cost: 'steady', effects: { oil: -6, fellowship: -6, compromise: 7, endurance: -4 },
          popup: 'Borrowed light',
          insight: 'Matthew 25:9 \u2014 No, lest there not be enough for us and you. Some things cannot be borrowed at midnight; they must be stored before it.' },
        { label: 'Share your oil with a struggling pilgrim', detail: 'Give what you have, trust God for the rest.',
          good: true, cost: 'costly', effects: { oil: -5, fellowship: 16, endurance: 10, truth: 5 },
          popup: 'Love in the dark',
          insight: 'Philippians 2:4 \u2014 Look not only to your own interests. Generosity at midnight reveals what your oil was for.' },
        { label: 'Sit down and sleep until dawn', detail: '"I will deal with it in the morning."',
          good: false, cost: 'rash', effects: { oil: -12, endurance: -10, compromise: 8, truth: -5 },
          popup: 'Fell asleep',
          insight: 'Matthew 25:5 \u2014 While they were sleeping, the cry came. The hour does not wait for the unprepared.' },
      ],
    },

    lastWatch: {
      title: 'The Last Watch', ref: 'Mark 13:35-37',
      scene: 'The darkest hour, just before dawn. Your oil is low, your body is spent, and the gate is not yet in sight. Every part of you wants to stop. This is the hour that decides the story.',
      options: [
        { label: 'Keep watch \u2014 one step, then the next', detail: 'No heroics. Just faithfulness.',
          good: true, cost: 'costly', effects: { endurance: 14, oil: 5, truth: 5, compromise: -5 },
          popup: 'Faithful to the end',
          insight: 'Mark 13:37 \u2014 What I say to you, I say to all: stay awake. Endurance is built from small, repeated obedience.' },
        { label: 'Set the lamp down and rest "just a moment"', detail: 'You have earned this.',
          good: false, cost: 'rash', effects: { oil: -12, endurance: -8, compromise: 10, truth: -4 },
          popup: 'Drifted off',
          insight: 'Matthew 26:41 \u2014 The spirit is willing, but the flesh is weak. The last watch is exactly where self-reliance fails.' },
        { label: 'Call out to God in the dark', detail: '"Lord, I cannot. You can."',
          good: true, cost: 'steady', effects: { oil: 9, endurance: 9, truth: 4, fellowship: 4 },
          popup: 'Grace in weakness',
          insight: '2 Corinthians 12:9 \u2014 My grace is sufficient for you. Admitting weakness in the dark is not failure; it is the door grace comes through.' },
        { label: 'Rehearse your own achievements for strength', detail: 'You have come this far on your own.',
          good: false, cost: 'steady', effects: { compromise: 7, endurance: -3, oil: -3, truth: -2 },
          popup: 'Self-reliance',
          insight: 'Jeremiah 17:5 \u2014 Cursed is the man who trusts in man. Confidence in your record will not light a lamp at midnight.' },
      ],
    },
  };

  const ENCOUNTERS = {
    limping: {
      name: 'A Limping Pilgrim',
      text: 'An older believer sits on a stone, wrapping a bleeding foot. "I do not think I can go on. I have been walking so long."',
      options: [
        { label: 'Pray with them and share a psalm', cost: 1,
          effects: { fellowship: 12, oil: 3, endurance: 4 }, popup: 'Fellowship +12',
          insight: 'Galatians 6:2 \u2014 Bear one another\u2019s burdens, and so fulfil the law of Christ.' },
        { label: 'Give them oil and bread', cost: 1,
          effects: { fellowship: 8, oil: -5, endurance: 3 }, popup: 'Shared what you had',
          insight: 'Luke 3:11 \u2014 Whoever has two tunics should share. Generosity costs the giver real oil.' },
        { label: 'Walk on \u2014 you have your own road', cost: 0,
          effects: { fellowship: -6, compromise: 4, oil: 2 }, popup: 'Walked past',
          insight: 'Luke 10:31-32 \u2014 The priest passed by on the other side. Speed is a poor reason to miss a neighbour.' },
      ],
    },
    doubting: {
      name: 'A Doubting Young Believer',
      text: '"I prayed and nothing changed. Maybe none of this is real." They are not hostile \u2014 just tired and honest.',
      options: [
        { label: 'Listen, then open the Word together', cost: 1,
          effects: { fellowship: 10, truth: 7, endurance: 3 }, popup: 'Word-rooted',
          insight: 'Romans 10:17 \u2014 Faith comes from hearing the word of Christ. Doubt often needs a text more than a pep talk.' },
        { label: 'Share your own unanswered prayer honestly', cost: 1,
          effects: { fellowship: 11, endurance: 5, oil: 2 }, popup: 'Honest fellowship',
          insight: '2 Corinthians 1:4 \u2014 Comfort others with the comfort you received. Honesty is a form of hospitality.' },
        { label: 'Correct them firmly for doubting', cost: 0,
          effects: { fellowship: -8, endurance: -2, truth: 2 }, popup: 'Wounded, not helped',
          insight: 'Jude 22 \u2014 Have mercy on those who doubt. Correction without compassion closes the door it meant to open.' },
      ],
    },
    joyful: {
      name: 'A Joyful Stranger',
      text: 'A pilgrim you have never met is singing on the road. They stop and offer you bread. "You looked thirsty. Here."',
      options: [
        { label: 'Receive it and pray together', cost: 0,
          effects: { fellowship: 9, oil: 5, endurance: 3 }, popup: 'Refreshed',
          insight: 'Hebrews 13:2 \u2014 Some have entertained angels without knowing it. Grace often arrives as a stranger with bread.' },
        { label: 'Share your journey with them', cost: 1,
          effects: { fellowship: 12, truth: 4, endurance: 4 }, popup: 'Fellowship +12',
          insight: 'Malachi 3:16 \u2014 Those who feared the Lord spoke with one another, and the Lord listened.' },
        { label: 'Decline politely and hurry on', cost: 0,
          effects: { fellowship: -3, oil: 1 }, popup: 'Hurried past',
          insight: 'Ecclesiastes 4:9-10 \u2014 Two are better than one. Even good haste can starve the soul.' },
      ],
    },
    confused: {
      name: 'A Confused Seeker',
      text: '"I have been to five meetings in five towns and heard five different gospels. Which one is true?"',
      options: [
        { label: 'Point them to Scripture as the standard', cost: 1,
          effects: { truth: 11, fellowship: 6, endurance: 3 }, popup: 'Discernment Sharp!',
          insight: '2 Timothy 3:16-17 \u2014 All Scripture is breathed out by God. Give seekers a standard, not just an opinion.' },
        { label: 'Invite them to walk with your camp', cost: 1,
          effects: { fellowship: 13, truth: 5, oil: 2 }, popup: 'Brought along in fellowship',
          insight: 'Acts 2:42 \u2014 They devoted themselves to teaching and fellowship. Belonging gives truth a place to grow.' },
        { label: 'Tell them it does not matter much', cost: 0,
          effects: { compromise: 8, truth: -6, fellowship: -2 }, popup: 'Compromise +8',
          insight: 'Galatians 1:6-7 \u2014 A different gospel is not a small matter. Indifference is not kindness to a searching soul.' },
      ],
    },
  };

  const ENDINGS = {
    gate: {
      id: 'gate', tone: 'victory',
      title: 'You Entered the Open Gate',
      verse: 'Matthew 25:10 \u2014 Those who were ready went in with him to the marriage feast.',
      body: 'You kept oil in your lamp, held the Word in your heart, and stood when the crowd left. The gate was narrow the whole way \u2014 and it was always open.',
    },
    stormStumble: {
      id: 'stormStumble', tone: 'mercy',
      title: 'You Stumbled in the Storm',
      verse: 'Matthew 14:30-31 \u2014 Lord, save me. Immediately Jesus reached out his hand.',
      body: 'The wind was stronger than your stored oil. You fell on the road \u2014 but the One who walks on water is still near. A stumble is not the end of the journey.',
    },
    lukewarm: {
      id: 'lukewarm', tone: 'warning',
      title: 'The Lamp Dimmed to Embers',
      verse: 'Revelation 3:15-16 \u2014 You are neither cold nor hot.',
      body: 'Shortcuts were cheaper than obedience, and silence was easier than witness. The lamp still smoulders \u2014 and Christ still stands at the door and knocks.',
    },
    oilDry: {
      id: 'oilDry', tone: 'mercy',
      title: 'Your Lamp Ran Dry',
      verse: 'Psalm 119:105 \u2014 Your word is a lamp to my feet.',
      body: 'You walked far, but the oil was spent on the road instead of stored in the secret place. The road does not end here. The altar is still standing.',
    },
    distracted: {
      id: 'distracted', tone: 'warning',
      title: 'You Took the Wide Road',
      verse: 'Proverbs 14:12 \u2014 There is a way that seems right to a man.',
      body: 'Comfort accumulated faster than conviction. You are still on a road \u2014 just not the narrow one. Turn back: the gate is still behind you, and still open.',
    },
  };

  const HELP = {
    title: 'How to Walk the Narrow Path',
    sections: [
      { h: 'The goal', p: 'Reach the open gate at milestone 30. There is no score to farm here \u2014 only one question: when the storm came, did you have oil?' },
      { h: 'Your focus', p: 'Every milestone gives you focus slots. Spend them on prayer, Scripture, fasting, fellowship or rest. Each slot you spend is a slot you cannot spend elsewhere. That trade-off is the whole game.' },
      { h: 'Lamp Oil', p: 'Devotion. It drains with time, with every step, and much faster in storms and when Compromise is high. Refill it in the secret place, before you need it.' },
      { h: 'Truth & Discernment', p: 'Word-rootedness. Grows through Scripture and by testing teaching. Above a certain level it reveals hints in trials and slows the drift into compromise.' },
      { h: 'Steadfastness', p: 'Endurance. Grows when you choose obedience over comfort, and it absorbs storm damage and stumbles.' },
      { h: 'Fellowship', p: 'Connection to faithful believers. Praying with others and helping pilgrims reduces oil drain, and high fellowship grants an extra focus slot.' },
      { h: 'Compromise', p: 'Lukewarmness. Rises with shortcuts, silence and tolerated sin. It dims the lamp, blurs discernment, and ends the run at 100.' },
      { h: 'The Midnight Watch', p: 'From milestone 25 the road goes dark. If your oil runs dry there, you stumble. Whatever you stored earlier is what you will have.' },
      { h: 'Controls', p: 'Space continue \u00b7 1/2/3/4 choose \u00b7 P pause \u00b7 F speed \u00b7 S save \u00b7 J journal \u00b7 H help \u00b7 M mute.' },
    ],
  };

  const REFLECTION_QUESTIONS = [
    'Which choice in this run felt most like a real decision you have faced? What made it hard?',
    'Where in your own life is it easiest to trade stored oil \u2014 prayer, Scripture, silence \u2014 for something urgent but not eternal?',
    'When our group met the flattering teacher, which response did we choose? Which would our real community choose under pressure?',
    'What is one concrete way our group can help each other keep oil in the lamp before the next storm, rather than during it?',
    'Who is one person we could bring along in fellowship this week, and what would that cost us?',
    'Where have we been tempted to keep the lamp hidden to avoid mockery, and what would it look like to lift it again?',
  ];

  global.NP_CONFIG = {
    TUNING: TUNING, SEASONS: SEASONS, PATH: PATH, NODE_BY_ID: NODE_BY_ID,
    NODE_ACTIONS: NODE_ACTIONS, ACTIONS: ACTIONS,
    TRIALS: TRIALS, ENCOUNTERS: ENCOUNTERS, ENDINGS: ENDINGS,
    HELP: HELP, REFLECTION_QUESTIONS: REFLECTION_QUESTIONS,
    SAVE_KEY: 'narrowpath.save.v1', SAVE_VERSION: 1,
  };
})(window);
