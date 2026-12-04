/* controls.js — keyboard and mouse for the expedition: WASD/arrows to fly,
   Space to brake, E to scan, R to dock, F to synthesize fuel, M for the
   atlas, U for the fabrication bay, H for the manual, V to mute, P to
   pause. Clicking any site on space or on the radar sets an autopilot
   course to it. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});

  function createControls(game, spaceCanvas, radarCanvas, atlasCanvas) {
    var keys = { up: false, down: false, left: false, right: false, brake: false };

    function clearFlightKeys() {
      keys.up = false;
      keys.down = false;
      keys.left = false;
      keys.right = false;
      keys.brake = false;
    }

    /* Convert a click on the space viewport into world coordinates, then
       find the nearest site close enough to count as picked. */
    function pickOnSpace(clientX, clientY) {
      var rect = spaceCanvas.getBoundingClientRect();
      var wx = clientX - rect.left - spaceCanvas.width * 0.5 + game.vessel.x;
      var wy = clientY - rect.top - spaceCanvas.height * 0.5 + game.vessel.y;
      var best = null;
      var bestD = Infinity;
      for (var i = 0; i < game.cluster.sites.length; i++) {
        var site = game.cluster.sites[i];
        var d = Math.hypot(wx - site.x, wy - site.y);
        var grab = Math.max(site.radius + 26, 42);
        if (d <= grab && d < bestD) { best = site; bestD = d; }
      }
      return best;
    }

    function pickOnChart(canvas, clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      var px = ((clientX - rect.left) / rect.width) * canvas.width;
      var py = ((clientY - rect.top) / rect.height) * canvas.height;
      var span = Survey.TUNE.clusterEdge * 1.06;
      var scale = Math.min(canvas.width, canvas.height) / (span * 2);
      var wx = (px - canvas.width * 0.5) / scale;
      var wy = (py - canvas.height * 0.5) / scale;
      var best = null;
      var bestD = Infinity;
      for (var i = 0; i < game.cluster.sites.length; i++) {
        var site = game.cluster.sites[i];
        var d = Math.hypot(wx - site.x, wy - site.y);
        if (d < 220 && d < bestD) { best = site; bestD = d; }
      }
      return best;
    }

    function onKeyDown(e) {
      var code = e.code;
      var key = e.key ? e.key.toLowerCase() : '';
      game.sound.unlock();

      if (game.screen === 'title') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          game.launch();
        } else if (key === 'h' || e.key === '?') {
          game.openOverlay('help');
        }
        return;
      }

      if (code === 'Escape') {
        if (game.overlay && game.overlay !== 'event') game.closeOverlay();
        else if (game.screen === 'playing' || game.screen === 'paused') game.togglePause();
        return;
      }

      if (game.overlay === 'event') return;

      if (key === 'm') { e.preventDefault(); game.openOverlay('atlas'); return; }
      if (key === 'u') { e.preventDefault(); game.openOverlay('fab'); return; }
      if (key === 'h' || e.key === '?') { e.preventDefault(); game.openOverlay('help'); return; }
      if (key === 'p') { e.preventDefault(); game.togglePause(); return; }
      if (key === 'v') { e.preventDefault(); game.toggleMute(); return; }

      if (game.screen !== 'playing' || game.overlay) return;

      if (code === 'KeyW' || code === 'ArrowUp') { e.preventDefault(); keys.up = true; }
      else if (code === 'KeyS' || code === 'ArrowDown') { e.preventDefault(); keys.down = true; }
      else if (code === 'KeyA' || code === 'ArrowLeft') { e.preventDefault(); keys.left = true; }
      else if (code === 'KeyD' || code === 'ArrowRight') { e.preventDefault(); keys.right = true; }
      else if (code === 'Space') { e.preventDefault(); keys.brake = true; }
      else if (key === 'e') { e.preventDefault(); Survey.SurveyOps.beginScan(game); }
      else if (key === 'r') { e.preventDefault(); Survey.SurveyOps.dockAtDepot(game); }
      else if (key === 'f') { e.preventDefault(); game.synthesizeFuel(); }
    }

    function onKeyUp(e) {
      var code = e.code;
      if (code === 'KeyW' || code === 'ArrowUp') keys.up = false;
      else if (code === 'KeyS' || code === 'ArrowDown') keys.down = false;
      else if (code === 'KeyA' || code === 'ArrowLeft') keys.left = false;
      else if (code === 'KeyD' || code === 'ArrowRight') keys.right = false;
      else if (code === 'Space') keys.brake = false;
    }

    scope.addEventListener('keydown', onKeyDown);
    scope.addEventListener('keyup', onKeyUp);
    scope.addEventListener('blur', clearFlightKeys);

    spaceCanvas.addEventListener('click', function (e) {
      if (game.screen !== 'playing' || game.overlay) return;
      game.sound.unlock();
      var site = pickOnSpace(e.clientX, e.clientY);
      if (site) game.setCourse(site.key, true);
    });

    radarCanvas.addEventListener('click', function (e) {
      if (game.screen !== 'playing') return;
      game.sound.unlock();
      var site = pickOnChart(radarCanvas, e.clientX, e.clientY);
      if (site) game.setCourse(site.key, true);
      else game.openOverlay('atlas');
    });

    atlasCanvas.addEventListener('click', function (e) {
      if (game.screen !== 'playing') return;
      var site = pickOnChart(atlasCanvas, e.clientX, e.clientY);
      if (site) {
        game.setCourse(site.key, true);
        game.closeOverlay();
      }
    });

    function wire(id, fn) {
      var node = document.getElementById(id);
      if (node) {
        node.addEventListener('click', function () {
          game.sound.unlock();
          game.sound.click();
          fn();
        });
      }
    }

    wire('go-start', function () { game.launch(); });
    wire('go-help-title', function () { game.openOverlay('help'); });
    wire('go-resume', function () { game.togglePause(); });
    wire('go-help-pause', function () { game.openOverlay('help'); });
    wire('go-restart-pause', function () { game.restart(game.cluster.seed); });
    wire('go-atlas', function () { game.openOverlay('atlas'); });
    wire('go-close-atlas', function () { game.closeOverlay(); });
    wire('go-fab', function () { game.openOverlay('fab'); });
    wire('go-close-fab', function () { game.closeOverlay(); });
    wire('go-help', function () { game.openOverlay('help'); });
    wire('go-close-help', function () { game.closeOverlay(); });
    wire('go-mute', function () { game.toggleMute(); });
    wire('go-pause', function () { game.togglePause(); });
    wire('act-scan', function () { Survey.SurveyOps.beginScan(game); });
    wire('act-dock', function () { Survey.SurveyOps.dockAtDepot(game); });
    wire('act-synth', function () { game.synthesizeFuel(); });
    wire('act-auto', function () {
      if (game.vessel.navKey) game.vessel.autopilot = !game.vessel.autopilot;
    });
    wire('go-win-replay', function () { game.restart(game.cluster.seed); });
    wire('go-win-new', function () { game.restart(game.nextSeed()); });
    wire('go-lost-replay', function () { game.restart(game.cluster.seed); });
    wire('go-lost-new', function () { game.restart(game.nextSeed()); });

    return { keys: keys, clearFlightKeys: clearFlightKeys };
  }

  Survey.Controls = { createControls: createControls };
})(typeof globalThis !== 'undefined' ? globalThis : window);
