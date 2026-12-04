/* survey.js — the expedition's paper trail and its win/lose rules:
   the Sol clock, the discovery log, active scanning, depot docking,
   floating harvest popups, and the atlas-complete / hull-lost / adrift
   end conditions. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});
  var TUNE = Survey.TUNE;

  /* Mission time: the expedition opens on SOL 01 at 06:00; a Sol is 42 s. */
  function solStamp(elapsed) {
    var perSol = TUNE.secondsPerSol;
    var shifted = elapsed + perSol * 0.25;
    var sol = Math.floor(shifted / perSol) + 1;
    var frac = (shifted % perSol) / perSol;
    var minutes = Math.floor(frac * 24 * 60);
    var hh = String(Math.floor(minutes / 60)).padStart(2, '0');
    var mm = String(minutes % 60).padStart(2, '0');
    return 'SOL ' + String(sol).padStart(2, '0') + ' · ' + hh + ':' + mm;
  }

  function logEntry(game, kind, text) {
    game.log.unshift({ when: solStamp(game.elapsed), kind: kind || 'info', text: text });
    if (game.log.length > 40) game.log.length = 40;
  }

  function floatPopup(game, x, y, text, color) {
    game.popups.push({ x: x, y: y, text: text, color: color || '#38bdf8', life: 1.8, full: 1.8 });
  }

  function atlasCount(cluster) {
    var charted = 0;
    for (var i = 0; i < cluster.worlds.length; i++) {
      if (cluster.worlds[i].charted) charted++;
    }
    return {
      charted: charted,
      total: cluster.worlds.length,
      vaultDone: Boolean(cluster.vault && cluster.vault.resolved)
    };
  }

  /* Nearest uncharted world, wreck or anomaly inside scanner reach. */
  function nearestScannable(vessel, cluster) {
    var numbers = Survey.Vessel.flightNumbers(vessel);
    var best = null;
    var bestD = Infinity;
    var candidates = cluster.worlds.concat([cluster.wreck, cluster.vault]);
    for (var i = 0; i < candidates.length; i++) {
      var site = candidates[i];
      if (!site) continue;
      if (site.kind === 'world' && site.charted) continue;
      if (site.kind === 'wreck' && site.salvaged) continue;
      if (site.kind === 'anomaly' && site.resolved) continue;
      var d = Math.hypot(vessel.x - site.x, vessel.y - site.y);
      if (d <= site.radius + numbers.scanReach && d < bestD) {
        best = site;
        bestD = d;
      }
    }
    return best;
  }

  function nearestDepot(vessel, cluster) {
    for (var i = 0; i < cluster.depots.length; i++) {
      var depot = cluster.depots[i];
      if (Math.hypot(vessel.x - depot.x, vessel.y - depot.y) <= depot.radius + TUNE.dockReach) {
        return depot;
      }
    }
    return null;
  }

  function beginScan(game) {
    if (game.screen !== 'playing') return false;
    if (game.scan) return false;
    var target = nearestScannable(game.vessel, game.cluster);
    if (!target) {
      game.announce('Move closer to an uncharted world or anomaly to scan');
      return false;
    }
    var numbers = Survey.Vessel.flightNumbers(game.vessel);
    game.scan = { targetKey: target.key, done: 0, span: numbers.scanTime, ping: 0 };
    game.sound.scanPing(0);
    return true;
  }

  function finishScan(game, target) {
    var vessel = game.vessel;
    if (target.kind === 'world') {
      target.charted = true;
      target.revealed = true;
      vessel.cargo.he3 += target.yield.he3;
      vessel.cargo.xeno += target.yield.xeno;
      vessel.cargo.relic += target.yield.relic;
      game.score += TUNE.ptsWorld;

      var parts = [];
      if (target.yield.he3) parts.push('+' + target.yield.he3 + ' He-3');
      if (target.yield.xeno) parts.push('+' + target.yield.xeno + ' Xeno');
      if (target.yield.relic) parts.push('+' + target.yield.relic + ' Relic');

      logEntry(
        game, 'discovery',
        'Charted ' + target.name + ' (' + target.biome + '): ' + target.lore +
        ' [' + parts.join(', ') + ']'
      );
      floatPopup(game, target.x, target.y - target.radius - 14, parts.join(' · '), '#34d399');
      game.sound.discovery();
      game.announce('Charted ' + target.name + '!');
    } else if (target.kind === 'wreck') {
      game.sound.discovery();
      game.openEncounter(Survey.Encounters.wreckEncounter(game, target));
    } else if (target.kind === 'anomaly') {
      game.sound.discovery();
      game.openEncounter(Survey.Encounters.vaultEncounter(game));
    }
  }

  function dockAtDepot(game) {
    var depot = nearestDepot(game.vessel, game.cluster);
    if (!depot) {
      game.announce('Fly within docking range of a Relay Station to refuel');
      return false;
    }
    var vessel = game.vessel;
    var fuelNeed = Math.round(vessel.tank - vessel.fuel);
    var hullNeed = Math.round(vessel.plating - vessel.hull);
    if (fuelNeed <= 0 && hullNeed <= 0) {
      game.announce(depot.name + ': Tanks & hull already at 100%');
      return false;
    }
    vessel.fuel = vessel.tank;
    vessel.hull = vessel.plating;
    vessel.adrift = 0;
    game.sound.refuel();
    logEntry(game, 'info', 'Serviced at ' + depot.name + ' (+' + fuelNeed + ' Fuel, +' + hullNeed + ' Hull).');
    floatPopup(game, vessel.x, vessel.y - 24, 'REFUELED & REPAIRED', '#38bdf8');
    game.announce(depot.name + ': Full Fuel & Hull Restored');
    return true;
  }

  /* Per-frame survey bookkeeping: popups, trickle refuel, scan progress,
     and the three ways an expedition ends. */
  function tickSurvey(game, dt) {
    var vessel = game.vessel;
    var cluster = game.cluster;

    for (var i = game.popups.length - 1; i >= 0; i--) {
      var pop = game.popups[i];
      pop.y -= 24 * dt;
      pop.life -= dt;
      if (pop.life <= 0) game.popups.splice(i, 1);
    }

    var depot = nearestDepot(vessel, cluster);
    if (depot && vessel.fuel < vessel.tank) {
      vessel.fuel = Math.min(vessel.tank, vessel.fuel + TUNE.dockTrickle * dt);
      vessel.adrift = 0;
    }

    if (game.scan) {
      var target = null;
      for (var s = 0; s < cluster.sites.length; s++) {
        if (cluster.sites[s].key === game.scan.targetKey) { target = cluster.sites[s]; break; }
      }
      var numbers = Survey.Vessel.flightNumbers(vessel);
      if (!target || Math.hypot(vessel.x - target.x, vessel.y - target.y) > target.radius + numbers.scanReach + 16) {
        game.scan = null;
        game.announce('Moved out of scan range — sweep aborted');
      } else {
        game.scan.done += dt;
        game.scan.ping += dt;
        if (game.scan.ping >= 0.42) {
          game.scan.ping = 0;
          game.sound.scanPing(game.scan.done / game.scan.span);
        }
        if (game.scan.done >= game.scan.span) {
          game.scan = null;
          finishScan(game, target);
        }
      }
    }

    if (vessel.hull <= 0) {
      vessel.hull = 0;
      game.endExpedition('hull');
      return;
    }

    var atlas = atlasCount(cluster);
    if (atlas.charted >= atlas.total && atlas.vaultDone) {
      game.endExpedition('victory');
      return;
    }

    if (vessel.fuel <= 0 && !depot) {
      vessel.adrift += dt;
      var left = Math.max(0, TUNE.adriftGrace - vessel.adrift);
      if (vessel.cargo.he3 >= TUNE.synthCostHe3) {
        game.announce('FUEL DRY! Press [F] to Synth Fuel (' + left.toFixed(1) + 's)');
      } else {
        game.announce('FUEL DEPLETED — ADRIFT (' + left.toFixed(1) + 's)');
      }
      if (vessel.adrift >= TUNE.adriftGrace) game.endExpedition('fuel');
    } else {
      vessel.adrift = 0;
    }
  }

  Survey.SurveyOps = {
    solStamp: solStamp,
    logEntry: logEntry,
    floatPopup: floatPopup,
    atlasCount: atlasCount,
    nearestScannable: nearestScannable,
    nearestDepot: nearestDepot,
    beginScan: beginScan,
    dockAtDepot: dockAtDepot,
    tickSurvey: tickSurvey
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
