/* shots.js — deterministic screenshot staging for the make.fun dossier.
   ?shot=start  → the title screen, telemetry bar and log already visible
   ?shot=play   → mid-flight: Kestrel sweeping Aurelia Prime, scan beam live,
                  log populated, cargo on the board
   ?shot=end    → the completed atlas: victory screen over the cluster
   Staging only rearranges game state; it never changes the rules, and a
   staged frame is frozen so the same URL always renders the same frame. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});

  function readQuery() {
    if (!scope.location || !scope.location.search) return new URLSearchParams('');
    return new URLSearchParams(scope.location.search);
  }

  function seedFromQuery() {
    var seed = readQuery().get('seed');
    return seed && seed.trim() ? seed.trim() : Survey.TUNE.seedDefault;
  }

  function shotFromQuery() {
    var shot = readQuery().get('shot');
    if (shot === 'start' || shot === 'play' || shot === 'end') return shot;
    return null;
  }

  /* A few fixed exhaust sparks so the play frame shows thrust at work. */
  function seedSparks(vessel) {
    var fx = vessel.fx;
    for (var i = 0; i < 26; i++) {
      var back = vessel.angle + Math.PI + fx.range(-0.26, 0.26);
      var speed = fx.range(85, 165);
      vessel.sparks.push({
        x: vessel.x + Math.cos(vessel.angle + Math.PI) * 14 - Math.cos(back) * i * 2.2,
        y: vessel.y + Math.sin(vessel.angle + Math.PI) * 14 - Math.sin(back) * i * 2.2,
        vx: Math.cos(back) * speed * 0.4,
        vy: Math.sin(back) * speed * 0.4,
        life: fx.range(0.12, 0.4),
        full: 0.45,
        size: fx.range(1.8, 3.8),
        color: fx.chance(0.55) ? '#38bdf8' : '#fbbf24'
      });
    }
  }

  function stageStart(game) {
    game.shotMode = 'start';
    game.frozen = true;
    /* Shift the camera down so the Kestrel herself renders below the title
       card, with Aurelia Prime and Relay Helicon framing the lower half. */
    game.camShift = { x: 0, y: -240 };
    if (scope.document && scope.document.body) {
      scope.document.body.classList.add('shot-frame');
    }
  }

  function stagePlay(game) {
    var vessel = game.vessel;
    var aurelia = game.cluster.worlds[0];
    var pyros = game.cluster.worlds[1];

    /* Park the Kestrel just off Aurelia's shoulder, nose on the planet. */
    var stand = aurelia.radius + 150;
    vessel.x = aurelia.x - stand * 0.92;
    vessel.y = aurelia.y + stand * 0.4;
    vessel.angle = Math.atan2(aurelia.y - vessel.y, aurelia.x - vessel.x);
    vessel.vx = 0;
    vessel.vy = 0;
    vessel.thrusting = true;
    vessel.navKey = aurelia.key;
    vessel.fuel = 68;
    vessel.hull = 92;
    vessel.cargo = { he3: 24, xeno: 13, relic: 3 };
    vessel.fab = { tank: 1, scanner: 1, hull: 0, thruster: 0 };
    seedSparks(vessel);

    /* One world already charted, one sweep in progress. */
    pyros.charted = true;
    pyros.revealed = true;
    game.score = 750;
    game.elapsed = 96;
    game.scan = { targetKey: aurelia.key, done: 0.9, span: 1.45, ping: 0 };

    Survey.SurveyOps.logEntry(game, 'info', 'Undocked from Relay Helicon. Survey all 7 worlds and resolve the Astrolabe Vault.');
    Survey.SurveyOps.logEntry(game, 'info', 'Serviced at Relay Helicon (+32 Fuel, +8 Hull).');
    Survey.SurveyOps.logEntry(game, 'discovery', 'Charted Pyros-IV (Volcanic Forge): Mantle fissures vent ultra-dense Helium-3 plumes into low orbit. [+15 He-3, +5 Xeno]');
    Survey.SurveyOps.logEntry(game, 'info', 'Telemetry lock on Aurelia Prime — wideband sweep running, 62% complete.');

    game.screen = 'playing';
    game.shotMode = 'play';
    game.frozen = true;
  }

  function stageEnd(game) {
    var vessel = game.vessel;
    game.cluster.worlds.forEach(function (w) {
      w.charted = true;
      w.revealed = true;
    });
    game.cluster.vault.charted = true;
    game.cluster.vault.resolved = true;
    game.cluster.wreck.salvaged = true;
    game.cluster.wreck.charted = true;
    vessel.cargo = { he3: 41, xeno: 36, relic: 12 };
    vessel.fuel = 74;
    vessel.hull = 88;
    game.score = 3420;
    game.elapsed = 384;
    Survey.SurveyOps.logEntry(game, 'discovery', 'Charted Ophion Gas Sea (Amber Super-Jovian): An anticyclonic storm eye conceals a floating pre-survey relay buoy. [+18 He-3, +7 Xeno, +2 Relics]');
    Survey.SurveyOps.logEntry(game, 'discovery', 'Astrolabe Vault harmonized! Deep-space anomaly resolved.');
    game.endExpedition('victory');
    game.shotMode = 'end';
    game.frozen = true;
  }

  /* Apply the ?shot= stage, if any, right after the expedition is built. */
  function stageShot(game) {
    var shot = shotFromQuery();
    if (!shot) return null;
    if (shot === 'start') stageStart(game);
    else if (shot === 'play') stagePlay(game);
    else if (shot === 'end') stageEnd(game);
    return shot;
  }

  Survey.Shots = {
    seedFromQuery: seedFromQuery,
    shotFromQuery: shotFromQuery,
    stageShot: stageShot
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
