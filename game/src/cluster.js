/* cluster.js — builds the whole survey cluster from one seed string.
   A G-type star at the centre, two fuel depots, seven worlds on their own
   orbital bands, a derelict wreck, the Astrolabe Vault anomaly, pirate
   patrols, nebulae and a three-layer parallax starfield. Deterministic:
   the same seed always lays out the same cluster. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});
  var TUNE = Survey.TUNE;

  /* The seven worlds the atlas must chart. Bands are distance from the star. */
  var WORLD_CARDS = [
    { key: 'aurelia', name: 'Aurelia Prime', biome: 'Oceanic Cradle', terrain: 'terran',
      radius: 56, near: 560, far: 720, base: '#1d6fa5', accent: '#34d399',
      halo: 'rgba(56, 189, 248, 0.35)', ring: false,
      yield: { he3: 10, xeno: 4, relic: 1 },
      lore: 'Sub-oceanic thermal vents harbor ancient beacon filaments.' },
    { key: 'pyros', name: 'Pyros-IV', biome: 'Volcanic Forge', terrain: 'volcanic',
      radius: 48, near: 460, far: 660, base: '#3b1c1a', accent: '#f97316',
      halo: 'rgba(249, 115, 22, 0.34)', ring: false,
      yield: { he3: 15, xeno: 5, relic: 0 },
      lore: 'Mantle fissures vent ultra-dense Helium-3 plumes into low orbit.' },
    { key: 'vespera', name: 'Vespera', biome: 'Ringed Ice Giant', terrain: 'ringed',
      radius: 68, near: 980, far: 1240, base: '#1e3a6e', accent: '#7dd3fc',
      halo: 'rgba(125, 211, 252, 0.32)', ring: true,
      yield: { he3: 12, xeno: 8, relic: 1 },
      lore: 'Cryo-shepherd moons stabilize crystalline Xenocrystal arcs inside the rings.' },
    { key: 'verdant', name: 'Verdant Reach', biome: 'Bioluminescent Moon', terrain: 'jungle',
      radius: 46, near: 860, far: 1120, base: '#0f3d3e', accent: '#4ade80',
      halo: 'rgba(45, 212, 191, 0.32)', ring: false,
      yield: { he3: 7, xeno: 10, relic: 1 },
      lore: 'Canopy flora emit coherent radio pulses aligned with the outer vault.' },
    { key: 'cinderfall', name: 'Cinderfall', biome: 'Shattered Spire World', terrain: 'crater',
      radius: 44, near: 1180, far: 1460, base: '#475569', accent: '#c084fc',
      halo: 'rgba(192, 132, 252, 0.25)', ring: false,
      yield: { he3: 6, xeno: 13, relic: 2 },
      lore: 'Impact basins exposed monolithic Xenocrystal spires deep beneath the regolith.' },
    { key: 'nyx', name: 'Nyx Horizon', biome: 'Tidal Dusk World', terrain: 'twilight',
      radius: 54, near: 1420, far: 1720, base: '#1e1b4b', accent: '#f59e0b',
      halo: 'rgba(245, 158, 11, 0.28)', ring: false,
      yield: { he3: 11, xeno: 8, relic: 2 },
      lore: 'Along the eternal twilight terminator stand untouched cartographic obelisks.' },
    { key: 'ophion', name: 'Ophion Gas Sea', biome: 'Amber Super-Jovian', terrain: 'gas',
      radius: 76, near: 1560, far: 1880, base: '#7c2d12', accent: '#fbbf24',
      halo: 'rgba(251, 191, 36, 0.32)', ring: true,
      yield: { he3: 18, xeno: 7, relic: 2 },
      lore: 'An anticyclonic storm eye conceals a floating pre-survey relay buoy.' }
  ];

  function gapSq(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return dx * dx + dy * dy;
  }

  /* Pick a spot inside an annulus sector that keeps clear of placed bodies. */
  function scatter(rng, near, far, midAngle, spread, taken, clearance) {
    for (var attempt = 0; attempt < 90; attempt++) {
      var dist = rng.range(near, far);
      var ang = midAngle + rng.range(-spread, spread);
      var x = Math.cos(ang) * dist;
      var y = Math.sin(ang) * dist;
      var clear = true;
      for (var i = 0; i < taken.length; i++) {
        if (gapSq(x, y, taken[i].x, taken[i].y) < clearance * clearance) {
          clear = false;
          break;
        }
      }
      if (clear) return { x: x, y: y, angle: ang };
    }
    return {
      x: Math.cos(midAngle) * (near + far) * 0.5,
      y: Math.sin(midAngle) * (near + far) * 0.5,
      angle: midAngle
    };
  }

  /* Procedural surface detail: craters, land blobs, ring tilt, a moonlet. */
  function paintTerrain(rng, card) {
    var craters = [];
    var patches = [];
    var i, a, frac;
    for (i = 0; i < 6; i++) {
      frac = rng.range(0.15, 0.72);
      a = rng.range(0, Math.PI * 2);
      craters.push({
        ox: Math.cos(a) * frac * card.radius,
        oy: Math.sin(a) * frac * card.radius,
        r: rng.range(4, card.radius * 0.22)
      });
    }
    for (i = 0; i < 5; i++) {
      frac = rng.range(0.1, 0.65);
      a = rng.range(0, Math.PI * 2);
      patches.push({
        ox: Math.cos(a) * frac * card.radius,
        oy: Math.sin(a) * frac * card.radius,
        rx: rng.range(card.radius * 0.18, card.radius * 0.42),
        ry: rng.range(card.radius * 0.12, card.radius * 0.3),
        rot: rng.range(0, Math.PI)
      });
    }
    return {
      ringTilt: rng.range(-0.42, 0.42),
      bandPhase: rng.range(0, 100),
      craters: craters,
      patches: patches,
      hasMoon: rng.chance(0.65),
      moonAngle: rng.range(0, Math.PI * 2),
      moonDrift: rng.range(0.22, 0.45) * (rng.chance(0.5) ? 1 : -1)
    };
  }

  function buildCluster(seedText) {
    var rng = Survey.Rng.makeRng(seedText || TUNE.seedDefault);
    var taken = [{ x: 0, y: 0 }];

    var star = {
      key: 'kestrel-alpha', kind: 'star', name: 'Kestrel-Alpha',
      biome: 'G-Type Main Star', x: 0, y: 0, radius: TUNE.starBody,
      corona: TUNE.starCorona, flare: TUNE.starFlare, charted: true
    };

    /* Relay Helicon: home depot, south-west of the star. */
    var heliconAng = rng.range(Math.PI * 0.68, Math.PI * 0.92);
    var heliconDist = rng.range(410, 470);
    var helicon = {
      key: 'station-helicon', kind: 'depot', name: 'Relay Helicon',
      biome: 'Survey Fuel Depot',
      x: Math.cos(heliconAng) * heliconDist,
      y: Math.sin(heliconAng) * heliconDist,
      radius: 26, charted: true,
      blurb: 'Coreward survey depot. Provides full refueling and hull patching.'
    };
    taken.push(helicon);

    /* Outpost Meridian: frontier depot on the outer-east side. */
    var mer = scatter(rng, 1180, 1420, -Math.PI * 0.0, Math.PI * 0.35, taken, 360);
    var meridian = {
      key: 'station-meridian', kind: 'depot', name: 'Outpost Meridian',
      biome: 'Frontier Fuel Depot', x: mer.x, y: mer.y, radius: 24, charted: true,
      blurb: 'Automated frontier refueling spire serving outer-rim expeditions.'
    };
    taken.push(meridian);

    /* Seven worlds, one per sector of the wheel, shuffled order of angles. */
    var wheel = rng.range(0, Math.PI * 2);
    var worlds = [];
    WORLD_CARDS.forEach(function (card, idx) {
      var spot;
      if (idx === 0) {
        /* Aurelia Prime sits close to Helicon so the first view feels rich. */
        var a0 = heliconAng + rng.range(0.38, 0.65);
        var d0 = rng.range(card.near, card.far);
        spot = { x: Math.cos(a0) * d0, y: Math.sin(a0) * d0 };
      } else {
        var sector = wheel + (idx / WORLD_CARDS.length) * Math.PI * 2;
        spot = scatter(rng, card.near, card.far, sector, 0.35, taken, 360);
      }
      var world = {
        key: card.key, kind: 'world', name: card.name, biome: card.biome,
        terrain: card.terrain, x: spot.x, y: spot.y, radius: card.radius,
        base: card.base, accent: card.accent, halo: card.halo, ring: card.ring,
        yield: {
          he3: card.yield.he3 + rng.whole(-2, 3),
          xeno: card.yield.xeno + rng.whole(-1, 3),
          relic: card.yield.relic
        },
        lore: card.lore, charted: false, revealed: false,
        terrainDetail: paintTerrain(rng, card)
      };
      worlds.push(world);
      taken.push(world);
    });

    /* The Astrolabe Vault: deep-space anomaly on the outer rim. */
    var vaultSpot = scatter(rng, 1720, 2020, wheel + Math.PI * 0.9, Math.PI * 0.42, taken, 400);
    var vault = {
      key: 'astrolabe-vault', kind: 'anomaly', name: 'The Astrolabe Vault',
      biome: 'Deep-Space Singularity', x: vaultSpot.x, y: vaultSpot.y, radius: 44,
      charted: false, resolved: false,
      yield: { he3: 10, xeno: 10, relic: 5 },
      lore: 'An ancient orbital astrolabe resonating across seven planetary harmonics.'
    };
    taken.push(vault);

    /* SSV Halcyon: a drifting derelict survey frigate. */
    var wreckSpot = scatter(rng, 920, 1380, 0, Math.PI, taken, 320);
    var wreck = {
      key: 'derelict-halcyon', kind: 'wreck', name: 'SSV Halcyon (Derelict)',
      biome: 'Drifting Survey Wreck', x: wreckSpot.x, y: wreckSpot.y, radius: 26,
      charted: false, salvaged: false,
      yield: { he3: 9, xeno: 6, relic: 2 },
      lore: 'Unpowered survey frigate broadcasting a loop of cluster telemetry.'
    };
    taken.push(wreck);

    /* Corsair drone patrols circling the outer-mid worlds. */
    var drones = [];
    [worlds[2], worlds[4], worlds[6]].forEach(function (anchor, i) {
      var orbit = 175 + i * 25;
      var start = rng.range(0, Math.PI * 2);
      drones.push({
        key: 'drone-' + (i + 1), kind: 'drone', name: 'Corsair Drone #' + (i + 1),
        anchorX: anchor.x, anchorY: anchor.y, orbit: orbit, angle: start,
        spin: (i % 2 === 0 ? 1 : -1) * rng.range(0.36, 0.52),
        x: anchor.x + Math.cos(start) * orbit,
        y: anchor.y + Math.sin(start) * orbit,
        radius: 16, active: true, cooldown: 0
      });
    });

    /* Soft nebula washes for depth. */
    var nebulaTints = [
      'rgba(56, 189, 248, 0.085)',
      'rgba(45, 212, 191, 0.075)',
      'rgba(168, 85, 247, 0.085)',
      'rgba(245, 158, 11, 0.065)'
    ];
    var nebulae = [];
    for (var n = 0; n < 16; n++) {
      nebulae.push({
        x: rng.range(-TUNE.clusterEdge * 0.95, TUNE.clusterEdge * 0.95),
        y: rng.range(-TUNE.clusterEdge * 0.95, TUNE.clusterEdge * 0.95),
        radius: rng.range(360, 760),
        color: rng.pick(nebulaTints),
        depth: rng.range(0.35, 0.65)
      });
    }

    /* Three parallax layers of background stars. */
    var starTints = ['#f8fafc', '#bae6fd', '#fde68a', '#e9d5ff', '#fed7aa'];
    var stars = [];
    for (var s = 0; s < 520; s++) {
      var layer = s < 240 ? 0.22 : s < 410 ? 0.45 : 0.72;
      stars.push({
        x: rng.range(-TUNE.clusterEdge * 1.25, TUNE.clusterEdge * 1.25),
        y: rng.range(-TUNE.clusterEdge * 1.25, TUNE.clusterEdge * 1.25),
        size: layer < 0.3 ? rng.range(0.8, 1.4) : layer < 0.5 ? rng.range(1.1, 2.0) : rng.range(1.4, 2.5),
        depth: layer,
        color: rng.pick(starTints),
        twinkle: rng.range(0, Math.PI * 2),
        alpha: rng.range(0.45, 0.95)
      });
    }

    /* Kestrel starts parked beside Helicon, nose toward Aurelia Prime. */
    var sx = helicon.x + 76;
    var sy = helicon.y + 42;
    var face = Math.atan2(worlds[0].y - sy, worlds[0].x - sx);

    var depots = [helicon, meridian];
    return {
      seed: rng.seed,
      rng: rng,
      star: star,
      depots: depots,
      worlds: worlds,
      vault: vault,
      wreck: wreck,
      drones: drones,
      sites: worlds.concat([vault, wreck]).concat(depots),
      nebulae: nebulae,
      stars: stars,
      spawn: { x: sx, y: sy, angle: face }
    };
  }

  Survey.Cluster = { buildCluster: buildCluster, WORLD_CARDS: WORLD_CARDS };
})(typeof globalThis !== 'undefined' ? globalThis : window);
