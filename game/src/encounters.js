/* encounters.js — the tactical decisions that pause flight: solar flares,
   corsair drone interceptions, the derelict SSV Halcyon, ion eddies, and
   the final Astrolabe Vault resolution. Each encounter is a small table of
   choices; each choice checks whether it can be picked, then applies its
   outcome to the vessel and the expedition. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});
  var TUNE = Survey.TUNE;

  function flareEncounter(game) {
    var vessel = game.vessel;
    return {
      key: 'solar-flare',
      eyebrow: 'STELLAR MAGNETIC SURGE',
      title: 'Solar Flare Eruption',
      desc: 'Kestrel-Alpha unleashes a coronal plasma wave directly across your bow. How do you ride the surge?',
      choices: [
        {
          label: 'Divert Power to Magnetic Shields',
          detail: '-10 Fuel · 0 Hull damage · +90 Score',
          canPick: function () { return vessel.fuel >= 10; },
          apply: function () {
            vessel.fuel = Math.max(0, vessel.fuel - 10);
            game.score += 90;
            return { kind: 'event', text: 'Rode out solar flare behind mag-shields (-10 Fuel).' };
          }
        },
        {
          label: 'Deploy Corona Particle Scoop',
          detail: '+9 Helium-3 · -12 Hull heat stress',
          canPick: function () { return true; },
          apply: function () {
            vessel.cargo.he3 += 9;
            vessel.hull = Math.max(0, vessel.hull - 12);
            game.score += 110;
            return { kind: 'event', text: 'Harvested +9 He-3 from solar flare (-12 Hull).' };
          }
        },
        {
          label: 'Drop Heat Sinks & Coast Through',
          detail: '-18 Hull · +12 Fuel thermal boost',
          canPick: function () { return true; },
          apply: function () {
            vessel.hull = Math.max(0, vessel.hull - 18);
            vessel.fuel = Math.min(vessel.tank, vessel.fuel + 12);
            game.score += 90;
            return { kind: 'danger', text: 'Braved solar flare (-18 Hull, +12 Fuel thermal recovery).' };
          }
        }
      ]
    };
  }

  function droneEncounter(game, drone) {
    var vessel = game.vessel;
    return {
      key: 'pirate-drone',
      eyebrow: 'HOSTILE AUTONOMOUS INTERCEPTOR',
      title: (drone ? drone.name : 'Corsair Drone') + ' Lock-On',
      desc: 'An armed salvage drone closes into firing vector, demanding cargo tribute or evasive maneuvers.',
      choices: [
        {
          label: 'Full Afterburner Evade',
          detail: '-14 Fuel · Clean escape · +90 Score',
          canPick: function () { return vessel.fuel >= 14; },
          apply: function () {
            vessel.fuel = Math.max(0, vessel.fuel - 14);
            game.score += 90;
            if (drone) drone.cooldown = 28;
            return { kind: 'event', text: 'Outran Corsair drone on full afterburners (-14 Fuel).' };
          }
        },
        {
          label: 'Overload Mining Laser & Counter-Fire',
          detail: 'Destroys drone · +7 Xeno, +1 Relic, +160 Score · -16 Hull',
          canPick: function () { return true; },
          apply: function () {
            vessel.hull = Math.max(0, vessel.hull - 16);
            vessel.cargo.xeno += 7;
            vessel.cargo.relic += 1;
            game.score += 160;
            if (drone) drone.active = false;
            return { kind: 'discovery', text: 'Disabled Corsair drone (+7 Xeno, +1 Relic, -16 Hull).' };
          }
        },
        {
          label: 'Jettison Helium-3 Thermal Decoy',
          detail: '-5 He-3 · Drone breaks pursuit intact',
          canPick: function () { return vessel.cargo.he3 >= 5; },
          apply: function () {
            vessel.cargo.he3 -= 5;
            game.score += 70;
            if (drone) drone.cooldown = 32;
            return { kind: 'event', text: 'Distracted Corsair drone with -5 He-3 thermal decoy.' };
          }
        }
      ]
    };
  }

  function wreckEncounter(game, wreck) {
    var vessel = game.vessel;
    function markSalvaged() {
      if (wreck) {
        wreck.salvaged = true;
        wreck.charted = true;
      }
    }
    return {
      key: 'derelict-ship',
      eyebrow: 'DERELICT HULL BOARDING',
      title: 'SSV Halcyon Salvage',
      desc: 'Your boarding tether latches onto the drifting survey frigate. Select which subsystem to strip before decay.',
      choices: [
        {
          label: 'Siphon Auxiliary Fuel Cells',
          detail: '+26 Fuel · +8 He-3 · +180 Score',
          canPick: function () { return true; },
          apply: function () {
            vessel.fuel = Math.min(vessel.tank, vessel.fuel + 26);
            vessel.cargo.he3 += 8;
            game.score += TUNE.ptsDerelict;
            markSalvaged();
            return { kind: 'discovery', text: 'Siphoned SSV Halcyon cells (+26 Fuel, +8 He-3).' };
          }
        },
        {
          label: 'Recover Black-Box & Relic Core',
          detail: '+3 Relic Fragments · Reveals all uncharted worlds · +220 Score',
          canPick: function () { return true; },
          apply: function () {
            vessel.cargo.relic += 3;
            game.score += 220;
            game.cluster.worlds.forEach(function (w) { w.revealed = true; });
            markSalvaged();
            return { kind: 'discovery', text: 'Extracted Halcyon black-box (+3 Relics, cluster charts revealed).' };
          }
        },
        {
          label: 'Weld Composite Hull Plates',
          detail: '+28 Hull Repair · +6 Xenocrystals · +180 Score',
          canPick: function () { return true; },
          apply: function () {
            vessel.hull = Math.min(vessel.plating, vessel.hull + 28);
            vessel.cargo.xeno += 6;
            game.score += TUNE.ptsDerelict;
            markSalvaged();
            return { kind: 'discovery', text: 'Patched Kestrel using Halcyon plating (+28 Hull, +6 Xeno).' };
          }
        }
      ]
    };
  }

  function eddyEncounter(game) {
    var vessel = game.vessel;
    return {
      key: 'ion-eddy',
      eyebrow: 'DEEP-SPACE TRANSIT ANOMALY',
      title: 'Subspace Ion Eddy',
      desc: 'A shimmering filament of charged xenon dust crosses your flight path.',
      choices: [
        {
          label: 'Tune Bussard Collector to Ion Stream',
          detail: '+6 Xenocrystals · +110 Score · -8 Fuel course correction',
          canPick: function () { return vessel.fuel >= 8; },
          apply: function () {
            vessel.fuel = Math.max(0, vessel.fuel - 8);
            vessel.cargo.xeno += 6;
            game.score += 110;
            return { kind: 'discovery', text: 'Collected +6 Xenocrystals from subspace ion eddy (-8 Fuel).' };
          }
        },
        {
          label: 'Surf Gravity Shear Wave',
          detail: '+14 Fuel saved via slingshot · -8 Hull turbulence',
          canPick: function () { return true; },
          apply: function () {
            vessel.fuel = Math.min(vessel.tank, vessel.fuel + 14);
            vessel.hull = Math.max(0, vessel.hull - 8);
            game.score += 90;
            return { kind: 'event', text: 'Surfed ion shear wave (+14 Fuel, -8 Hull).' };
          }
        }
      ]
    };
  }

  function vaultEncounter(game) {
    var vessel = game.vessel;
    var vault = game.cluster.vault;
    function resolve() {
      vault.charted = true;
      vault.resolved = true;
      game.score += TUNE.ptsVault;
    }
    return {
      key: 'astrolabe-resolve',
      eyebrow: 'DEEP-SPACE ANOMALY LOCKED',
      title: 'Resolve The Astrolabe Vault',
      desc: 'The seven-ringed Astrolabe Vault opens its core harmonic aperture to the Kestrel. Choose how to finalize the survey.',
      choices: [
        {
          label: 'Transmit Harmonic Atlas Cipher',
          detail: 'Resolves Anomaly · +500 Score · +4 Relics · +10 He-3',
          canPick: function () { return true; },
          apply: function () {
            resolve();
            vessel.cargo.relic += 4;
            vessel.cargo.he3 += 10;
            return { kind: 'discovery', text: 'Astrolabe Vault harmonized! Deep-space anomaly resolved.' };
          }
        },
        {
          label: 'Extract Quantum Vault Core',
          detail: 'Resolves Anomaly · +500 Score · +5 Relics · +10 Xeno (-10 Hull strain)',
          canPick: function () { return true; },
          apply: function () {
            resolve();
            vessel.cargo.relic += 5;
            vessel.cargo.xeno += 10;
            vessel.hull = Math.max(0, vessel.hull - 10);
            return { kind: 'discovery', text: 'Extracted Astrolabe Vault core! Anomaly resolved (-10 Hull).' };
          }
        }
      ]
    };
  }

  /* Patrol drones drift on their orbits; proximity or transit can trigger one. */
  function tickEncounters(game, dt) {
    var cluster = game.cluster;
    var vessel = game.vessel;

    for (var i = 0; i < cluster.worlds.length; i++) {
      var detail = cluster.worlds[i].terrainDetail;
      if (detail.hasMoon) detail.moonAngle += detail.moonDrift * dt;
    }

    for (var d = 0; d < cluster.drones.length; d++) {
      var drone = cluster.drones[d];
      if (!drone.active) continue;
      if (drone.cooldown > 0) drone.cooldown = Math.max(0, drone.cooldown - dt);
      drone.angle += drone.spin * dt;
      drone.x = drone.anchorX + Math.cos(drone.angle) * drone.orbit;
      drone.y = drone.anchorY + Math.sin(drone.angle) * drone.orbit;

      if (game.encounterTimer <= 0 && drone.cooldown <= 0) {
        var dist = Math.hypot(vessel.x - drone.x, vessel.y - drone.y);
        if (dist < drone.radius + TUNE.vesselRadius + 42) {
          game.encounterTimer = TUNE.encounterCooldown;
          game.openEncounter(droneEncounter(game, drone));
          return;
        }
      }
    }

    if (game.encounterTimer > 0) {
      game.encounterTimer = Math.max(0, game.encounterTimer - dt);
      return;
    }

    /* Flares lick at ships that linger in the star's danger band. */
    var starD = Math.hypot(vessel.x - cluster.star.x, vessel.y - cluster.star.y);
    if (starD < cluster.star.flare && starD > cluster.star.radius + 25) {
      if (cluster.rng.chance(0.45 * dt)) {
        game.encounterTimer = TUNE.encounterCooldown;
        game.openEncounter(flareEncounter(game));
        return;
      }
    }

    /* A fast cruise through deep space sometimes stirs something up. */
    game.transitTimer += dt;
    if (game.transitTimer >= TUNE.transitEventEvery) {
      game.transitTimer = 0;
      if (Math.hypot(vessel.vx, vessel.vy) > 45) {
        game.encounterTimer = TUNE.encounterCooldown;
        if (cluster.rng.next() < 0.55) game.openEncounter(eddyEncounter(game));
        else game.openEncounter(flareEncounter(game));
      }
    }
  }

  Survey.Encounters = {
    flareEncounter: flareEncounter,
    droneEncounter: droneEncounter,
    wreckEncounter: wreckEncounter,
    eddyEncounter: eddyEncounter,
    vaultEncounter: vaultEncounter,
    tickEncounters: tickEncounters
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
