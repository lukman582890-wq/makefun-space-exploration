/* boot.js — expedition entry point: builds the game state, owns the
   requestAnimationFrame loop, and wires every module together.
   ?seed= picks another cluster; ?shot= stages a frozen screenshot frame. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});

  function start() {
    var spaceCanvas = document.getElementById('space-canvas');
    var radarCanvas = document.getElementById('radar-canvas');
    var atlasCanvas = document.getElementById('atlas-canvas');

    var sound = Survey.Sound.makeSound();
    var panel = Survey.Panel.createPanel();

    var game = {
      screen: 'title',        /* title | playing | paused | victory | lost */
      overlay: null,          /* null | atlas | fab | help | event */
      cluster: null,
      vessel: null,
      score: 0,
      elapsed: 0,
      log: [],
      popups: [],
      scan: null,
      encounter: null,
      encounterTimer: 8,
      transitTimer: 0,
      alertText: '',
      alertTimer: 0,
      shotMode: null,
      frozen: false,
      sound: sound,

      announce: function (text) {
        game.alertText = text;
        game.alertTimer = 3.0;
      },

      nextSeed: function () {
        var n = game.cluster.rng.whole(10, 99);
        var tag = game.cluster.rng.pick(['ALPHA', 'CYGNUS', 'LYRA', 'ORION', 'VELA', 'DRACO']);
        return tag + '-' + n;
      },

      buildExpedition: function (seed) {
        game.cluster = Survey.Cluster.buildCluster(seed);
        game.vessel = Survey.Vessel.newVessel(game.cluster.spawn);
        game.vessel.navKey = game.cluster.worlds[0].key;
        game.score = 0;
        game.elapsed = 0;
        game.log = [];
        game.popups = [];
        game.scan = null;
        game.encounter = null;
        game.encounterTimer = 10;
        game.transitTimer = 0;
        game.alertText = '';
        game.alertTimer = 0;
        game.overlay = null;
        Survey.SurveyOps.logEntry(
          game, 'info',
          'Undocked from Relay Helicon. Survey all 7 worlds and resolve the Astrolabe Vault.'
        );
      },

      launch: function () {
        game.screen = 'playing';
        game.overlay = null;
        game.announce('Aurelia Prime marked on Nav — Thrust [W] or Click to Autopilot');
        panel.syncViews(game);
      },

      restart: function (seed) {
        game.buildExpedition(seed);
        game.screen = 'playing';
        game.sound.setThrust(false, 0);
        panel.syncViews(game);
      },

      setCourse: function (key, autopilot) {
        var found = false;
        for (var i = 0; i < game.cluster.sites.length; i++) {
          if (game.cluster.sites[i].key === key) { found = true; break; }
        }
        if (!found) return;
        var site = game.cluster.sites[i];
        game.vessel.navKey = key;
        game.vessel.autopilot = Boolean(autopilot);
        game.announce((autopilot ? 'Autopilot course set: ' : 'Nav locked: ') + site.name);
      },

      togglePause: function () {
        if (game.screen === 'playing') game.screen = 'paused';
        else if (game.screen === 'paused') game.screen = 'playing';
        game.sound.setThrust(false, 0);
        panel.syncViews(game);
      },

      toggleMute: function () {
        sound.toggleMute();
        panel.refresh(game);
      },

      openOverlay: function (name) {
        if (game.overlay === 'event') return;
        if (game.overlay === name) {
          game.closeOverlay();
          return;
        }
        game.overlay = name;
        game.sound.setThrust(false, 0);
        if (name === 'fab') {
          panel.renderFab(game, game.buyUpgrade);
        } else if (name === 'atlas') {
          panel.renderAtlasList(game, function (key) {
            game.setCourse(key, true);
            game.closeOverlay();
          });
        }
        panel.syncViews(game);
      },

      closeOverlay: function () {
        if (game.overlay === 'event') return;
        game.overlay = null;
        panel.syncViews(game);
      },

      synthesizeFuel: function () {
        var res = Survey.Vessel.synthesizeFuel(game.vessel);
        if (!res.ok) {
          game.announce(res.why);
          return;
        }
        sound.refuel();
        Survey.SurveyOps.logEntry(game, 'info', 'Synthesized +' + res.gained + ' Fuel from ' + Survey.TUNE.synthCostHe3 + ' He-3.');
        Survey.SurveyOps.floatPopup(game, game.vessel.x, game.vessel.y - 22, '+' + res.gained + ' FUEL', '#38bdf8');
        game.announce('Synthesized +' + res.gained + ' Fuel');
      },

      buyUpgrade: function (key) {
        var res = Survey.Vessel.buyFabrication(game.vessel, key);
        if (!res.ok) {
          game.announce(res.why);
          return;
        }
        game.score += Survey.TUNE.ptsUpgrade;
        sound.upgrade();
        Survey.SurveyOps.logEntry(game, 'upgrade', 'Installed ' + res.spec.title + ' (Tier ' + res.tier + ').');
        panel.renderFab(game, game.buyUpgrade);
        panel.refresh(game);
      },

      openEncounter: function (enc) {
        game.encounter = enc;
        game.overlay = 'event';
        game.sound.setThrust(false, 0);
        game.sound.alert();
        controls.clearFlightKeys();
        panel.renderEncounter(enc, function (choice) {
          var outcome = choice.apply();
          Survey.SurveyOps.logEntry(game, outcome.kind, outcome.text);
          game.encounter = null;
          game.overlay = null;
          panel.syncViews(game);
          panel.refresh(game);
        });
        panel.syncViews(game);
      },

      endExpedition: function (outcome) {
        game.sound.setThrust(false, 0);
        controls.clearFlightKeys();
        game.overlay = null;

        if (outcome === 'victory') {
          var fuelBonus = Math.round(game.vessel.fuel * 2);
          var hullBonus = Math.round(game.vessel.hull * 2);
          game.score += fuelBonus + hullBonus;
          game.screen = 'victory';
          sound.victory();
          panel.el.winBlurb.textContent =
            'All 7 worlds charted and the Astrolabe Vault harmonized! Bonus +' +
            (fuelBonus + hullBonus) +
            ' pts for surviving hull & fuel reserves.';
          panel.renderEndStats(panel.el.winStats, game);
        } else {
          game.screen = 'lost';
          sound.gameOver();
          if (outcome === 'fuel') {
            panel.el.lostTitle.textContent = 'ADRIFT IN DEEP SPACE';
            panel.el.lostBlurb.textContent =
              'Fuel reserves hit zero with no Helium-3 synthesis available. The Kestrel drifted beyond beacon range.';
          } else {
            panel.el.lostTitle.textContent = 'HULL INTEGRITY FAILED';
            panel.el.lostBlurb.textContent =
              'Structural hull breaches overwhelmed the Kestrel amidst cluster hazards.';
          }
          panel.renderEndStats(panel.el.lostStats, game);
        }
        panel.syncViews(game);
      }
    };

    var controls = Survey.Controls.createControls(game, spaceCanvas, radarCanvas, atlasCanvas);

    function fitCanvas() {
      spaceCanvas.width = scope.innerWidth;
      spaceCanvas.height = scope.innerHeight;
    }
    scope.addEventListener('resize', fitCanvas);
    fitCanvas();

    game.buildExpedition(Survey.Shots.seedFromQuery());
    Survey.Shots.stageShot(game);
    panel.syncViews(game);
    panel.refresh(game);

    var lastTs = 0;
    function frame(ts) {
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      /* Frozen screenshot frames render at one fixed moment in time. */
      var timeSec = game.frozen ? 12.0 : ts / 1000;

      if (game.alertTimer > 0) game.alertTimer = Math.max(0, game.alertTimer - dt);

      if (!game.frozen && game.screen === 'playing' && !game.overlay) {
        game.elapsed += dt;

        Survey.Vessel.stepVessel(game.vessel, controls.keys, game.cluster, dt, {
          alert: game.announce,
          coronaBurn: function (dmg) {
            game.vessel.hull = Math.max(0, game.vessel.hull - dmg);
            sound.alert();
            Survey.SurveyOps.logEntry(game, 'danger', 'Scorched by Kestrel-Alpha corona (-' + dmg + ' Hull).');
            game.announce('SOLAR CORONA BURN -' + dmg + ' HULL');
          }
        });

        sound.setThrust(game.vessel.thrusting, 1);

        Survey.Encounters.tickEncounters(game, dt);
        Survey.SurveyOps.tickSurvey(game, dt);
      } else {
        sound.setThrust(false, 0);
      }

      Survey.Painter.paintMain(spaceCanvas, game, timeSec);
      if (game.screen !== 'title' || game.shotMode) {
        Survey.Painter.paintChart(radarCanvas, game, timeSec, false);
        if (game.overlay === 'atlas') {
          Survey.Painter.paintChart(atlasCanvas, game, timeSec, true);
        }
        panel.refresh(game);
      }

      scope.requestAnimationFrame(frame);
    }

    scope.requestAnimationFrame(frame);

    /* Exposed for play-testing from the console and the screenshot harness. */
    scope.SurveyGame = game;
  }

  if (scope.document) {
    if (scope.document.readyState === 'loading') {
      scope.document.addEventListener('DOMContentLoaded', start);
    } else {
      start();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
