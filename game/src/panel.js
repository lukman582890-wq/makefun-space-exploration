/* panel.js — the DOM side of the expedition: the telemetry bar, gauges,
   cargo chips, discovery log, nav card, atlas list, fabrication bay,
   encounter modal, help, and the victory / loss screens. The canvas draws
   space; this file draws everything the pilot reads. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});

  function createPanel() {
    var el = {
      hud: document.getElementById('hud'),
      sol: document.getElementById('top-sol'),
      score: document.getElementById('top-score'),
      atlas: document.getElementById('top-atlas'),
      fuelNum: document.getElementById('top-fuel-num'),
      fuelFill: document.getElementById('top-fuel-fill'),
      hullNum: document.getElementById('top-hull-num'),
      hullFill: document.getElementById('top-hull-fill'),
      he3: document.getElementById('top-he3'),
      xeno: document.getElementById('top-xeno'),
      relic: document.getElementById('top-relic'),
      seedTag: document.getElementById('top-seed'),
      logList: document.getElementById('log-list'),
      navTitle: document.getElementById('nav-title'),
      navRange: document.getElementById('nav-range'),
      navBlurb: document.getElementById('nav-blurb'),
      navState: document.getElementById('nav-state'),
      navSpeed: document.getElementById('nav-speed'),
      actScan: document.getElementById('act-scan'),
      actDock: document.getElementById('act-dock'),
      actSynth: document.getElementById('act-synth'),
      actAuto: document.getElementById('act-auto'),
      muteBtn: document.getElementById('go-mute'),
      alert: document.getElementById('alert-banner'),
      viewTitle: document.getElementById('view-title'),
      titleSeed: document.getElementById('title-seed'),
      viewPause: document.getElementById('view-pause'),
      viewAtlas: document.getElementById('view-atlas'),
      atlasList: document.getElementById('atlas-list'),
      viewFab: document.getElementById('view-fab'),
      fabCargo: document.getElementById('fab-cargo'),
      fabGrid: document.getElementById('fab-grid'),
      viewEvent: document.getElementById('view-event'),
      eventKicker: document.getElementById('event-kicker'),
      eventTitle: document.getElementById('event-title'),
      eventBlurb: document.getElementById('event-blurb'),
      eventChoices: document.getElementById('event-choices'),
      viewHelp: document.getElementById('view-help'),
      viewWin: document.getElementById('view-win'),
      winBlurb: document.getElementById('win-blurb'),
      winStats: document.getElementById('win-stats'),
      viewLost: document.getElementById('view-lost'),
      lostTitle: document.getElementById('lost-title'),
      lostBlurb: document.getElementById('lost-blurb'),
      lostStats: document.getElementById('lost-stats')
    };

    var lastLogKey = '';

    /* Show exactly the screens that match the expedition's current state. */
    function syncViews(game) {
      el.hud.classList.toggle('hidden', game.screen === 'title' && !game.shotMode);
      el.viewTitle.classList.toggle('hidden', game.screen !== 'title');
      el.viewPause.classList.toggle('hidden', game.screen !== 'paused');
      el.viewAtlas.classList.toggle('hidden', game.overlay !== 'atlas');
      el.viewFab.classList.toggle('hidden', game.overlay !== 'fab');
      el.viewHelp.classList.toggle('hidden', game.overlay !== 'help');
      el.viewEvent.classList.toggle('hidden', game.overlay !== 'event');
      el.viewWin.classList.toggle('hidden', game.screen !== 'victory');
      el.viewLost.classList.toggle('hidden', game.screen !== 'lost');
      el.titleSeed.textContent = game.cluster.seed;
      el.seedTag.textContent = game.cluster.seed;
    }

    function syncLog(game) {
      var key = game.log.length + ':' + (game.log[0] ? game.log[0].text : '');
      if (key === lastLogKey) return;
      lastLogKey = key;
      el.logList.innerHTML = '';
      for (var i = 0; i < game.log.length; i++) {
        var entry = game.log[i];
        var li = document.createElement('li');
        li.className = 'log-line kind-' + entry.kind;
        var when = document.createElement('span');
        when.className = 'log-when';
        when.textContent = entry.when;
        var body = document.createElement('span');
        body.textContent = entry.text;
        li.appendChild(when);
        li.appendChild(body);
        el.logList.appendChild(li);
      }
    }

    function renderFab(game, onBuy) {
      var vessel = game.vessel;
      el.fabCargo.innerHTML =
        '<span>CARGO:</span>' +
        '<span class="accent-cyan">He-3: ' + vessel.cargo.he3 + '</span>' +
        '<span style="color:#c084fc">Xeno: ' + vessel.cargo.xeno + '</span>' +
        '<span class="accent-gold">Relics: ' + vessel.cargo.relic + '</span>';

      el.fabGrid.innerHTML = '';
      Survey.TUNE.FABRICATION.forEach(function (spec) {
        var tier = vessel.fab[spec.key] || 0;
        var maxed = tier >= spec.tiers;
        var price = maxed ? null : spec.price[tier];
        var afford = !maxed &&
          vessel.cargo.he3 >= price.he3 &&
          vessel.cargo.xeno >= price.xeno &&
          vessel.cargo.relic >= price.relic;

        var card = document.createElement('div');
        card.className = 'fab-card';

        var head = document.createElement('div');
        head.className = 'fab-head';
        var pips = '■'.repeat(tier) + '□'.repeat(spec.tiers - tier);
        head.innerHTML = '<h3>' + spec.title + '</h3><span class="tier-pips">' + pips + ' T' + tier + '/' + spec.tiers + '</span>';

        var blurb = document.createElement('p');
        blurb.className = 'fab-blurb';
        blurb.textContent = spec.blurb;

        var foot = document.createElement('div');
        foot.className = 'fab-foot';
        var cost = document.createElement('span');
        cost.className = 'fab-cost';
        if (maxed) {
          cost.textContent = 'MAXED OUT';
        } else {
          var bits = [];
          if (price.he3) bits.push(price.he3 + ' He-3');
          if (price.xeno) bits.push(price.xeno + ' Xeno');
          if (price.relic) bits.push(price.relic + ' Relic');
          cost.textContent = 'Cost: ' + bits.join(' · ');
        }
        var btn = document.createElement('button');
        btn.className = 'action-btn ' + (afford ? 'primary' : '');
        btn.textContent = maxed ? 'Installed' : 'Install T' + (tier + 1);
        btn.disabled = maxed || !afford;
        btn.addEventListener('click', function () { onBuy(spec.key); });

        foot.appendChild(cost);
        foot.appendChild(btn);
        card.appendChild(head);
        card.appendChild(blurb);
        card.appendChild(foot);
        el.fabGrid.appendChild(card);
      });
    }

    function renderAtlasList(game, onPick) {
      el.atlasList.innerHTML = '';
      var ordered = game.cluster.worlds.concat([game.cluster.vault, game.cluster.wreck]).concat(game.cluster.depots);
      ordered.forEach(function (site) {
        var li = document.createElement('li');
        li.className = 'site-row' + (game.vessel.navKey === site.key ? ' selected' : '');
        var dist = Math.round(Math.hypot(site.x - game.vessel.x, site.y - game.vessel.y));
        var left = document.createElement('span');
        left.textContent = site.name + ' (' + dist + 'u)';
        var badge = document.createElement('span');
        badge.className = 'site-badge';
        if (site.kind === 'depot') badge.textContent = 'DEPOT';
        else if (site.kind === 'anomaly') badge.textContent = site.resolved ? 'RESOLVED' : 'ANOMALY';
        else if (site.kind === 'wreck') badge.textContent = site.salvaged ? 'SALVAGED' : 'WRECK';
        else badge.textContent = site.charted ? 'CHARTED' : 'UNSCANNED';
        li.appendChild(left);
        li.appendChild(badge);
        li.addEventListener('click', function () { onPick(site.key); });
        el.atlasList.appendChild(li);
      });
    }

    function renderEncounter(enc, onChoose) {
      el.eventKicker.textContent = enc.eyebrow;
      el.eventTitle.textContent = enc.title;
      el.eventBlurb.textContent = enc.desc;
      el.eventChoices.innerHTML = '';
      enc.choices.forEach(function (choice) {
        var btn = document.createElement('button');
        btn.className = 'event-choice-btn';
        btn.disabled = !choice.canPick();
        var title = document.createElement('span');
        title.className = 'choice-title';
        title.textContent = choice.label;
        var sub = document.createElement('span');
        sub.className = 'choice-sub';
        sub.textContent = choice.detail;
        btn.appendChild(title);
        btn.appendChild(sub);
        btn.addEventListener('click', function () { onChoose(choice); });
        el.eventChoices.appendChild(btn);
      });
    }

    function renderEndStats(container, game) {
      var atlas = Survey.SurveyOps.atlasCount(game.cluster);
      var rows = [
        ['FINAL SCORE', String(game.score)],
        ['MISSION CLOCK', Survey.SurveyOps.solStamp(game.elapsed)],
        ['WORLDS CHARTED', atlas.charted + ' / ' + atlas.total],
        ['ANOMALY', atlas.vaultDone ? 'RESOLVED' : 'UNRESOLVED'],
        ['CARGO RESERVES', game.vessel.cargo.he3 + ' He-3 · ' + game.vessel.cargo.xeno + ' Xeno · ' + game.vessel.cargo.relic + ' Relics'],
        ['CLUSTER SEED', game.cluster.seed]
      ];
      container.innerHTML = '';
      rows.forEach(function (row) {
        var box = document.createElement('div');
        box.className = 'end-stat-box';
        box.innerHTML = '<span class="label">' + row[0] + '</span><span class="val">' + row[1] + '</span>';
        container.appendChild(box);
      });
    }

    function refresh(game) {
      var vessel = game.vessel;
      var atlas = Survey.SurveyOps.atlasCount(game.cluster);

      el.sol.textContent = Survey.SurveyOps.solStamp(game.elapsed);
      el.score.textContent = String(game.score);
      el.atlas.textContent = atlas.charted + '/' + atlas.total + ' WORLDS · ' + (atlas.vaultDone ? 'ANOMALY OK' : 'ANOMALY');

      var fuelPct = Math.max(0, Math.min(100, (vessel.fuel / vessel.tank) * 100));
      el.fuelNum.textContent = Math.round(vessel.fuel) + ' / ' + vessel.tank;
      el.fuelFill.style.width = fuelPct.toFixed(1) + '%';
      el.fuelFill.style.background = fuelPct < 24 ? '#f43f5e' : 'linear-gradient(90deg, #0ea5e9, #38bdf8)';

      var hullPct = Math.max(0, Math.min(100, (vessel.hull / vessel.plating) * 100));
      el.hullNum.textContent = Math.round(vessel.hull) + ' / ' + vessel.plating;
      el.hullFill.style.width = hullPct.toFixed(1) + '%';
      el.hullFill.style.background = hullPct < 30 ? '#f43f5e' : 'linear-gradient(90deg, #10b981, #34d399)';

      el.he3.textContent = String(vessel.cargo.he3);
      el.xeno.textContent = String(vessel.cargo.xeno);
      el.relic.textContent = String(vessel.cargo.relic);
      el.muteBtn.textContent = game.sound.muted() ? 'Audio: OFF' : 'Audio: ON';

      var target = null;
      if (vessel.navKey) {
        for (var i = 0; i < game.cluster.sites.length; i++) {
          if (game.cluster.sites[i].key === vessel.navKey) { target = game.cluster.sites[i]; break; }
        }
      }
      var scannable = Survey.SurveyOps.nearestScannable(vessel, game.cluster);
      var depot = Survey.SurveyOps.nearestDepot(vessel, game.cluster);
      el.navSpeed.textContent = Math.round(Math.hypot(vessel.vx, vessel.vy)) + ' u/s';

      if (target) {
        var d = Math.round(Math.hypot(target.x - vessel.x, target.y - vessel.y));
        el.navTitle.textContent = target.name.toUpperCase();
        el.navRange.textContent = d + ' u';
        el.navBlurb.textContent = (target.charted && target.lore)
          ? target.lore
          : (target.blurb || target.biome + ' — fly within scan range and press [E].');
        el.navState.textContent = vessel.autopilot
          ? 'AUTOPILOT ENGAGED'
          : (scannable && scannable.key === target.key ? 'IN SCAN RANGE' : 'COURSE SET');
        el.actAuto.disabled = false;
        el.actAuto.textContent = vessel.autopilot ? 'Cancel Auto' : 'Autopilot';
      } else if (scannable) {
        el.navTitle.textContent = scannable.name.toUpperCase();
        el.navRange.textContent = 'IN RANGE';
        el.navBlurb.textContent = scannable.biome + ' detected inside wideband scanner envelope.';
        el.navState.textContent = 'READY TO SCAN';
        el.actAuto.disabled = true;
      } else {
        el.navTitle.textContent = 'NO NAV TARGET';
        el.navRange.textContent = 'CLICK ANY SITE';
        el.navBlurb.textContent = 'Fly with WASD/Arrows or click any world on space or radar to engage autopilot.';
        el.navState.textContent = 'MANUAL FLIGHT';
        el.actAuto.disabled = true;
      }

      el.actScan.disabled = !scannable || Boolean(game.scan);
      el.actScan.textContent = game.scan ? 'Scanning...' : 'Scan [E]';
      el.actDock.disabled = !depot;
      el.actSynth.disabled = vessel.cargo.he3 < Survey.TUNE.synthCostHe3 || vessel.fuel >= vessel.tank - 0.5;

      if (game.alertTimer > 0 && game.alertText) {
        el.alert.textContent = game.alertText;
        el.alert.classList.remove('hidden');
      } else {
        el.alert.classList.add('hidden');
      }

      syncLog(game);
    }

    return {
      el: el,
      syncViews: syncViews,
      refresh: refresh,
      renderFab: renderFab,
      renderAtlasList: renderAtlasList,
      renderEncounter: renderEncounter,
      renderEndStats: renderEndStats
    };
  }

  Survey.Panel = { createPanel: createPanel };
})(typeof globalThis !== 'undefined' ? globalThis : window);
