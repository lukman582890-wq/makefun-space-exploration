/* tuning.js — every number that shapes how KESTREL SURVEY feels.
   One place to retune the whole expedition: flight, fuel, scanning,
   the Sol clock, scoring, and the four fabrication upgrades. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});

  var TUNE = {
    seedDefault: 'KESTREL-07',
    clusterEdge: 2400,
    starBody: 92,
    starCorona: 235,
    starFlare: 315,

    // Vessel handling
    vesselRadius: 13,
    turnRate: 3.5,        // radians per second
    mainThrust: 270,      // world units per second^2
    retroThrust: 135,
    topSpeed: 300,        // world units per second
    coastDrag: 0.90,      // velocity kept per second while coasting
    brakeDrag: 0.05,      // velocity kept per second while braking
    burnMain: 4.0,        // fuel per second under main thrust
    burnRetro: 2.2,
    burnBrake: 1.4,
    tankBase: 100,
    hullBase: 100,

    // Emergency synthesis: Helium-3 into fuel
    synthCostHe3: 3,
    synthFuel: 28,
    adriftGrace: 4.5,     // seconds of fuel-less drift before the run ends

    // Surveying & docking
    scanReach: 135,       // extra units beyond a body's radius
    scanTime: 1.45,       // seconds for a full sweep
    dockReach: 110,       // extra units beyond a depot's radius
    dockTrickle: 14,      // fuel per second while parked at a depot

    // Mission clock & encounter pacing
    secondsPerSol: 42,
    encounterCooldown: 24,
    transitEventEvery: 34,

    // Scoring
    ptsWorld: 250,
    ptsDerelict: 180,
    ptsVault: 500,
    ptsUpgrade: 100,
    ptsEvent: 90,

    // Fabrication bay: four systems, three tiers each
    FABRICATION: [
      {
        key: 'tank',
        title: 'Auxiliary Fuel Pod',
        tag: 'Bigger Tank',
        blurb: '+40 max fuel per tier, and +25 fuel fitted on the spot.',
        tiers: 3,
        price: [
          { he3: 8, xeno: 2, relic: 0 },
          { he3: 14, xeno: 5, relic: 0 },
          { he3: 22, xeno: 8, relic: 1 }
        ],
        tankPerTier: 40
      },
      {
        key: 'scanner',
        title: 'Wideband Survey Array',
        tag: 'Better Scanner',
        blurb: '+65 scan reach and +28% sweep speed per tier. Take it before the outer vault.',
        tiers: 3,
        price: [
          { he3: 4, xeno: 6, relic: 0 },
          { he3: 8, xeno: 10, relic: 1 },
          { he3: 12, xeno: 14, relic: 2 }
        ],
        reachPerTier: 65,
        speedPerTier: 0.28
      },
      {
        key: 'hull',
        title: 'Composite Hull Plating',
        tag: 'Stronger Hull',
        blurb: '+35 max hull per tier, and +25 hull patched on the spot.',
        tiers: 3,
        price: [
          { he3: 6, xeno: 5, relic: 0 },
          { he3: 12, xeno: 9, relic: 1 },
          { he3: 18, xeno: 14, relic: 2 }
        ],
        hullPerTier: 35
      },
      {
        key: 'thruster',
        title: 'Magnetoplasm Thrusters',
        tag: 'Ion Drive',
        blurb: '-16% fuel burn and +12% top speed and thrust per tier.',
        tiers: 3,
        price: [
          { he3: 10, xeno: 4, relic: 1 },
          { he3: 16, xeno: 8, relic: 2 },
          { he3: 24, xeno: 12, relic: 3 }
        ],
        burnCutPerTier: 0.16,
        speedPerTier: 0.12
      }
    ],

    PALETTE: {
      deep: '#050811',
      grid: 'rgba(56, 189, 248, 0.065)',
      cyan: '#38bdf8',
      teal: '#2dd4bf',
      gold: '#fbbf24',
      violet: '#c084fc',
      danger: '#f43f5e',
      good: '#34d399',
      paper: '#f8fafc'
    }
  };

  Survey.TUNE = TUNE;
})(typeof globalThis !== 'undefined' ? globalThis : window);
