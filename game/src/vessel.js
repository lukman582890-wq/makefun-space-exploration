/* vessel.js — the survey vessel itself: Newtonian thrust and drift,
   autopilot course-keeping, fuel burn, exhaust and RCS particles,
   emergency fuel synthesis, and the fabrication-bay upgrades. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});
  var TUNE = Survey.TUNE;

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function newVessel(spawn) {
    return {
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      angle: spawn.angle || 0,
      fuel: TUNE.tankBase,
      tank: TUNE.tankBase,
      hull: TUNE.hullBase,
      plating: TUNE.hullBase,
      cargo: { he3: 2, xeno: 0, relic: 0 },   // a small emergency He-3 reserve
      fab: { tank: 0, scanner: 0, hull: 0, thruster: 0 },
      thrusting: false,
      reversing: false,
      braking: false,
      turning: 0,
      autopilot: false,
      navKey: null,
      adrift: 0,
      coronaTimer: 0,
      sparks: [],
      fx: Survey.Rng.makeRng('KESTREL-FX')
    };
  }

  /* Effective flight numbers after fabrication upgrades. */
  function flightNumbers(vessel) {
    var fab = vessel.fab;
    var thrusterSpec = TUNE.FABRICATION[3];
    var scannerSpec = TUNE.FABRICATION[1];
    return {
      topSpeed: TUNE.topSpeed * (1 + fab.thruster * thrusterSpec.speedPerTier),
      thrust: TUNE.mainThrust * (1 + fab.thruster * thrusterSpec.speedPerTier),
      burnScale: Math.max(0.45, 1 - fab.thruster * thrusterSpec.burnCutPerTier),
      scanReach: TUNE.scanReach + fab.scanner * scannerSpec.reachPerTier,
      scanTime: TUNE.scanTime / (1 + fab.scanner * scannerSpec.speedPerTier)
    };
  }

  function addSpark(vessel, x, y, vx, vy, life, size, color) {
    if (vessel.sparks.length > 260) vessel.sparks.shift();
    vessel.sparks.push({ x: x, y: y, vx: vx, vy: vy, life: life, full: life, size: size, color: color });
  }

  function blowExhaust(vessel, dt, mode) {
    var rng = vessel.fx;
    var rate = mode === 'main' ? 55 : 26;
    var count = Math.max(1, Math.floor(rate * dt + rng.next()));
    for (var i = 0; i < count; i++) {
      if (mode === 'main') {
        var back = vessel.angle + Math.PI + rng.range(-0.26, 0.26);
        var speed = rng.range(85, 165);
        addSpark(
          vessel,
          vessel.x + Math.cos(vessel.angle + Math.PI) * 14,
          vessel.y + Math.sin(vessel.angle + Math.PI) * 14,
          vessel.vx * 0.35 + Math.cos(back) * speed,
          vessel.vy * 0.35 + Math.sin(back) * speed,
          rng.range(0.22, 0.45), rng.range(1.8, 3.8),
          rng.chance(0.55) ? '#38bdf8' : '#fbbf24'
        );
      } else {
        var fwd = vessel.angle + rng.range(-0.35, 0.35);
        var spd = rng.range(60, 115);
        addSpark(
          vessel,
          vessel.x + Math.cos(vessel.angle) * 12,
          vessel.y + Math.sin(vessel.angle) * 12,
          vessel.vx * 0.3 + Math.cos(fwd) * spd,
          vessel.vy * 0.3 + Math.sin(fwd) * spd,
          rng.range(0.16, 0.32), rng.range(1.5, 2.8), '#bae6fd'
        );
      }
    }
  }

  function puffRcs(vessel, dir) {
    var rng = vessel.fx;
    if (!rng.chance(0.65)) return;
    var side = vessel.angle + (dir > 0 ? -Math.PI / 2 : Math.PI / 2) + rng.range(-0.2, 0.2);
    addSpark(
      vessel,
      vessel.x + Math.cos(vessel.angle) * 8,
      vessel.y + Math.sin(vessel.angle) * 8,
      vessel.vx * 0.5 + Math.cos(side) * rng.range(45, 80),
      vessel.vy * 0.5 + Math.sin(side) * rng.range(45, 80),
      0.2, 1.6, '#e2e8f0'
    );
  }

  function ageSparks(vessel, dt) {
    for (var i = vessel.sparks.length - 1; i >= 0; i--) {
      var p = vessel.sparks[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) vessel.sparks.splice(i, 1);
    }
  }

  /* Autopilot: turn toward the nav target, cruise, then brake into orbit. */
  function autopilotCommands(vessel, cluster, numbers, hooks) {
    var target = null;
    for (var i = 0; i < cluster.sites.length; i++) {
      if (cluster.sites[i].key === vessel.navKey) { target = cluster.sites[i]; break; }
    }
    if (!target) {
      vessel.autopilot = false;
      return { turn: 0, thrust: false, reverse: false, brake: false };
    }
    var dx = target.x - vessel.x;
    var dy = target.y - vessel.y;
    var dist = Math.hypot(dx, dy);
    var hold = target.radius + 78;
    var speed = Math.hypot(vessel.vx, vessel.vy);

    if (dist <= hold && speed < 14) {
      vessel.vx = 0;
      vessel.vy = 0;
      vessel.autopilot = false;
      if (hooks && hooks.alert) hooks.alert('Arrived in orbit of ' + target.name);
      return { turn: 0, thrust: false, reverse: false, brake: false };
    }
    if (dist <= hold + 35) {
      return { turn: 0, thrust: false, reverse: false, brake: true };
    }
    var want = Math.atan2(dy, dx);
    var diff = wrapAngle(want - vessel.angle);
    var turn = Math.abs(diff) > 0.06 ? (diff > 0 ? 1 : -1) : 0;
    var cruise = Math.min(numbers.topSpeed * 0.85, Math.max(40, (dist - hold) * 0.72));
    var forward = vessel.vx * Math.cos(vessel.angle) + vessel.vy * Math.sin(vessel.angle);
    var thrust = Math.abs(diff) < 0.48 && forward < cruise && vessel.fuel > 0;
    var brake = forward > cruise + 30;
    return { turn: turn, thrust: thrust, reverse: false, brake: brake };
  }

  /* One physics step: steering, thrust, fuel, drift, bounds, hazards. */
  function stepVessel(vessel, keys, cluster, dt, hooks) {
    var numbers = flightNumbers(vessel);

    var steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    var manual = steer !== 0 || keys.up || keys.down || keys.brake;
    if (manual && vessel.autopilot) vessel.autopilot = false;

    var cmd = { turn: steer, thrust: !!keys.up, reverse: !!keys.down, brake: !!keys.brake };
    if (vessel.autopilot && vessel.navKey) {
      cmd = autopilotCommands(vessel, cluster, numbers, hooks);
    }

    /* Rotation works even on empty tanks, slower on backup flywheels. */
    var turnScale = vessel.fuel > 0 ? 1 : 0.65;
    vessel.turning = cmd.turn;
    if (cmd.turn !== 0) {
      vessel.angle = wrapAngle(vessel.angle + cmd.turn * TUNE.turnRate * turnScale * dt);
      puffRcs(vessel, cmd.turn);
    }

    vessel.thrusting = false;
    vessel.reversing = false;
    vessel.braking = false;

    if (vessel.fuel > 0) {
      if (cmd.thrust) {
        vessel.vx += Math.cos(vessel.angle) * numbers.thrust * dt;
        vessel.vy += Math.sin(vessel.angle) * numbers.thrust * dt;
        vessel.fuel = Math.max(0, vessel.fuel - TUNE.burnMain * numbers.burnScale * dt);
        vessel.thrusting = true;
        blowExhaust(vessel, dt, 'main');
      } else if (cmd.reverse) {
        vessel.vx -= Math.cos(vessel.angle) * TUNE.retroThrust * dt;
        vessel.vy -= Math.sin(vessel.angle) * TUNE.retroThrust * dt;
        vessel.fuel = Math.max(0, vessel.fuel - TUNE.burnRetro * numbers.burnScale * dt);
        vessel.reversing = true;
        blowExhaust(vessel, dt, 'retro');
      }
      if (cmd.brake) {
        var spd = Math.hypot(vessel.vx, vessel.vy);
        if (spd > 2) {
          var factor = Math.pow(TUNE.brakeDrag, dt);
          vessel.vx *= factor;
          vessel.vy *= factor;
          vessel.fuel = Math.max(0, vessel.fuel - TUNE.burnBrake * numbers.burnScale * dt);
          vessel.braking = true;
          blowExhaust(vessel, dt, 'retro');
        } else {
          vessel.vx = 0;
          vessel.vy = 0;
        }
      }
    } else {
      vessel.autopilot = false;
    }

    /* Gentle cosmic drag while coasting with engines off. */
    if (!vessel.thrusting && !vessel.reversing && !vessel.braking) {
      var drag = Math.pow(TUNE.coastDrag, dt);
      vessel.vx *= drag;
      vessel.vy *= drag;
    }

    var now = Math.hypot(vessel.vx, vessel.vy);
    if (now > numbers.topSpeed) {
      var s = numbers.topSpeed / now;
      vessel.vx *= s;
      vessel.vy *= s;
    }

    vessel.x += vessel.vx * dt;
    vessel.y += vessel.vy * dt;

    /* Soft cluster edge: reflect the velocity back inside. */
    var fromCentre = Math.hypot(vessel.x, vessel.y);
    if (fromCentre > TUNE.clusterEdge) {
      var nx = vessel.x / fromCentre;
      var ny = vessel.y / fromCentre;
      vessel.x = nx * TUNE.clusterEdge;
      vessel.y = ny * TUNE.clusterEdge;
      var outward = vessel.vx * nx + vessel.vy * ny;
      if (outward > 0) {
        vessel.vx -= nx * outward * 1.4;
        vessel.vy -= ny * outward * 1.4;
      }
      if (hooks && hooks.alert) hooks.alert('Cluster Perimeter — Vector Reflected');
    }

    /* Worlds push the hull out rather than swallowing it. */
    for (var w = 0; w < cluster.worlds.length; w++) {
      var p = cluster.worlds[w];
      var dx = vessel.x - p.x;
      var dy = vessel.y - p.y;
      var d = Math.hypot(dx, dy);
      var minD = p.radius + TUNE.vesselRadius + 4;
      if (d < minD && d > 0.001) {
        var px = dx / d;
        var py = dy / d;
        vessel.x = p.x + px * minD;
        vessel.y = p.y + py * minD;
        var inward = vessel.vx * px + vessel.vy * py;
        if (inward < 0) {
          vessel.vx -= px * inward * 1.2;
          vessel.vy -= py * inward * 1.2;
        }
      }
    }

    /* The star's corona scorches anything that kisses it. */
    if (vessel.coronaTimer > 0) vessel.coronaTimer = Math.max(0, vessel.coronaTimer - dt);
    var starD = Math.hypot(vessel.x - cluster.star.x, vessel.y - cluster.star.y);
    if (starD < cluster.star.radius + TUNE.vesselRadius + 18) {
      var sx = (vessel.x - cluster.star.x) / Math.max(1, starD);
      var sy = (vessel.y - cluster.star.y) / Math.max(1, starD);
      var edge = cluster.star.radius + TUNE.vesselRadius + 20;
      vessel.x = cluster.star.x + sx * edge;
      vessel.y = cluster.star.y + sy * edge;
      vessel.vx = sx * 120;
      vessel.vy = sy * 120;
      if (vessel.coronaTimer <= 0 && hooks && hooks.coronaBurn) {
        vessel.coronaTimer = 2.0;
        hooks.coronaBurn(14);
      }
    }

    ageSparks(vessel, dt);
  }

  /* Burn 3 He-3 into emergency fuel. */
  function synthesizeFuel(vessel) {
    if (vessel.cargo.he3 < TUNE.synthCostHe3) {
      return { ok: false, why: 'Need ' + TUNE.synthCostHe3 + ' He-3 to synthesize fuel.' };
    }
    if (vessel.fuel >= vessel.tank - 0.5) {
      return { ok: false, why: 'Fuel tanks already full.' };
    }
    vessel.cargo.he3 -= TUNE.synthCostHe3;
    var gained = Math.min(TUNE.synthFuel, vessel.tank - vessel.fuel);
    vessel.fuel = Math.min(vessel.tank, vessel.fuel + TUNE.synthFuel);
    vessel.adrift = 0;
    return { ok: true, gained: Math.round(gained) };
  }

  /* Buy one fabrication tier with cargo. */
  function buyFabrication(vessel, key) {
    var spec = null;
    for (var i = 0; i < TUNE.FABRICATION.length; i++) {
      if (TUNE.FABRICATION[i].key === key) { spec = TUNE.FABRICATION[i]; break; }
    }
    if (!spec) return { ok: false, why: 'Unknown upgrade.' };
    var tier = vessel.fab[key] || 0;
    if (tier >= spec.tiers) return { ok: false, why: 'Already at max tier.' };
    var price = spec.price[tier];
    if (vessel.cargo.he3 < price.he3 || vessel.cargo.xeno < price.xeno || vessel.cargo.relic < price.relic) {
      return { ok: false, why: 'Insufficient resources.' };
    }
    vessel.cargo.he3 -= price.he3;
    vessel.cargo.xeno -= price.xeno;
    vessel.cargo.relic -= price.relic;
    vessel.fab[key] = tier + 1;
    if (key === 'tank') {
      vessel.tank += spec.tankPerTier;
      vessel.fuel = Math.min(vessel.tank, vessel.fuel + 25);
    } else if (key === 'hull') {
      vessel.plating += spec.hullPerTier;
      vessel.hull = Math.min(vessel.plating, vessel.hull + 25);
    }
    return { ok: true, spec: spec, tier: vessel.fab[key] };
  }

  Survey.Vessel = {
    newVessel: newVessel,
    flightNumbers: flightNumbers,
    stepVessel: stepVessel,
    synthesizeFuel: synthesizeFuel,
    buyFabrication: buyFabrication
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
