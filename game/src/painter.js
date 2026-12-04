/* painter.js — every pixel the expedition shows: the parallax starfield
   and nebulae, the sector grid, the burning star, seven procedurally
   painted worlds, depots, the vault, the derelict, drone patrols, the
   Kestrel herself with thrust flame and exhaust, scan beams, floating
   harvest notes, off-screen waypoints, and the radar / star-atlas charts. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});
  var TUNE = Survey.TUNE;

  function paintBackdrop(ctx, cluster, camX, camY, w, h, time) {
    var wash = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    wash.addColorStop(0, '#0a1226');
    wash.addColorStop(1, '#040710');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);

    for (var i = 0; i < cluster.nebulae.length; i++) {
      var n = cluster.nebulae[i];
      var sx = n.x - camX * n.depth + w * 0.5;
      var sy = n.y - camY * n.depth + h * 0.5;
      if (sx < -n.radius || sx > w + n.radius || sy < -n.radius || sy > h + n.radius) continue;
      var g = ctx.createRadialGradient(sx, sy, n.radius * 0.08, sx, sy, n.radius);
      g.addColorStop(0, n.color);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, n.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    for (var j = 0; j < cluster.stars.length; j++) {
      var s = cluster.stars[j];
      var px = s.x - camX * s.depth + w * 0.5;
      var py = s.y - camY * s.depth + h * 0.5;
      if (px < -4 || px > w + 4 || py < -4 || py > h + 4) continue;
      ctx.globalAlpha = s.alpha * (0.72 + 0.28 * Math.sin(time * 2.1 + s.twinkle));
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(px, py, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function paintGrid(ctx, camX, camY, w, h) {
    var step = 320;
    var left = camX - w * 0.5;
    var top = camY - h * 0.5;
    var startX = Math.floor(left / step) * step;
    var startY = Math.floor(top / step) * step;

    ctx.strokeStyle = TUNE.PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = startX; gx < left + w + step; gx += step) {
      ctx.moveTo(gx - left, 0);
      ctx.lineTo(gx - left, h);
    }
    for (var gy = startY; gy < top + h + step; gy += step) {
      ctx.moveTo(0, gy - top);
      ctx.lineTo(w, gy - top);
    }
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([6, 12]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    [600, 1200, 1800, TUNE.clusterEdge].forEach(function (r) {
      ctx.beginPath();
      ctx.arc(-left, -top, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.restore();
  }

  function paintStar(ctx, star, time) {
    var pulse = 1 + 0.05 * Math.sin(time * 2.4);
    var flare = ctx.createRadialGradient(
      star.x, star.y, star.radius * 0.6,
      star.x, star.y, star.flare * pulse
    );
    flare.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
    flare.addColorStop(0.28, 'rgba(251, 191, 36, 0.45)');
    flare.addColorStop(0.65, 'rgba(249, 115, 22, 0.14)');
    flare.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.flare * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.setLineDash([5, 9]);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.flare, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    var core = ctx.createRadialGradient(
      star.x - 18, star.y - 18, 12,
      star.x, star.y, star.radius
    );
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.45, '#fde047');
    core.addColorStop(1, '#ea580c');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function paintRing(ctx, world, front) {
    var detail = world.terrainDetail;
    ctx.save();
    ctx.translate(world.x, world.y);
    ctx.rotate(detail.ringTilt);
    var a0 = front ? 0 : Math.PI;
    var a1 = front ? Math.PI : Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, world.radius * 1.85, world.radius * 0.48, 0, a0, a1);
    ctx.strokeStyle = world.terrain === 'ringed'
      ? 'rgba(186, 230, 253, 0.55)'
      : 'rgba(251, 191, 36, 0.34)';
    ctx.lineWidth = world.radius * 0.22;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, world.radius * 1.5, world.radius * 0.38, 0, a0, a1);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  /* One world's surface, painted from its terrain kind and seeded detail. */
  function paintSurface(ctx, world) {
    var detail = world.terrainDetail;
    var r = world.radius;
    var kind = world.terrain;
    var i, b;

    if (kind === 'terran' || kind === 'jungle') {
      ctx.fillStyle = world.accent;
      ctx.globalAlpha = kind === 'jungle' ? 0.55 : 0.72;
      for (i = 0; i < detail.patches.length; i++) {
        b = detail.patches[i];
        ctx.beginPath();
        ctx.ellipse(world.x + b.ox, world.y + b.oy, b.rx, b.ry, b.rot, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(world.x - r, world.y - r * 0.38, r * 2, r * 0.14);
      ctx.fillRect(world.x - r, world.y + r * 0.2, r * 2, r * 0.1);
      ctx.globalAlpha = 1;
    } else if (kind === 'volcanic') {
      ctx.strokeStyle = world.accent;
      ctx.lineWidth = 2.4;
      for (i = 0; i < detail.patches.length; i++) {
        b = detail.patches[i];
        ctx.beginPath();
        ctx.moveTo(world.x + b.ox - b.rx * 0.7, world.y + b.oy);
        ctx.quadraticCurveTo(world.x, world.y + b.oy * 0.4, world.x + b.ox + b.rx * 0.7, world.y - b.oy * 0.3);
        ctx.stroke();
      }
    } else if (kind === 'ringed' || kind === 'gas') {
      for (var band = -3; band <= 3; band++) {
        ctx.fillStyle = band % 2 === 0 ? world.accent : 'rgba(255,255,255,0.18)';
        ctx.globalAlpha = band % 2 === 0 ? 0.34 : 0.16;
        ctx.fillRect(world.x - r, world.y + band * (r * 0.24), r * 2, r * 0.15);
      }
      ctx.globalAlpha = 1;
      if (kind === 'gas') {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.ellipse(world.x + r * 0.24, world.y + r * 0.18, r * 0.22, r * 0.13, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'crater') {
      for (i = 0; i < detail.craters.length; i++) {
        var c = detail.craters[i];
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.beginPath();
        ctx.arc(world.x + c.ox, world.y + c.oy, c.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.4)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    } else if (kind === 'twilight') {
      ctx.fillStyle = world.accent;
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.arc(world.x - r * 0.45, world.y, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function paintWorld(ctx, world, selected, inReach, time) {
    var detail = world.terrainDetail;
    var r = world.radius;

    if (world.ring) paintRing(ctx, world, false);

    var halo = ctx.createRadialGradient(world.x, world.y, r * 0.85, world.x, world.y, r * 1.38);
    halo.addColorStop(0, world.halo);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(world.x, world.y, r * 1.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(world.x, world.y, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = world.base;
    ctx.fillRect(world.x - r, world.y - r, r * 2, r * 2);
    paintSurface(ctx, world);

    /* Night side falls away from the star at the cluster centre. */
    var sunAng = Math.atan2(-world.y, -world.x);
    var litX = world.x + Math.cos(sunAng) * r * 0.42;
    var litY = world.y + Math.sin(sunAng) * r * 0.42;
    var shade = ctx.createRadialGradient(litX, litY, r * 0.18, world.x, world.y, r * 1.15);
    shade.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    shade.addColorStop(0.6, 'rgba(0, 0, 0, 0.15)');
    shade.addColorStop(1, 'rgba(2, 6, 23, 0.82)');
    ctx.fillStyle = shade;
    ctx.fillRect(world.x - r, world.y - r, r * 2, r * 2);
    ctx.restore();

    if (world.ring) paintRing(ctx, world, true);

    if (detail.hasMoon) {
      var mx = world.x + Math.cos(detail.moonAngle) * (r * 1.45);
      var my = world.y + Math.sin(detail.moonAngle) * (r * 1.45);
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (inReach && !world.charted) {
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(world.x, world.y, r + 14 + Math.sin(time * 4) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    paintCaption(ctx, world.x, world.y + r + 18, world.name,
      world.charted ? 'CHARTED' : 'UNSCANNED',
      world.charted ? '#34d399' : '#38bdf8', selected);
  }

  function paintDepot(ctx, depot, selected, time) {
    ctx.save();
    ctx.translate(depot.x, depot.y);
    ctx.rotate(time * 0.25);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2;
      var px = Math.cos(a) * depot.radius;
      var py = Math.sin(a) * depot.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-depot.radius, 0);
    ctx.lineTo(depot.radius, 0);
    ctx.moveTo(0, -depot.radius);
    ctx.lineTo(0, depot.radius);
    ctx.stroke();
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    paintCaption(ctx, depot.x, depot.y + depot.radius + 18, depot.name, 'REFUEL DEPOT', '#2dd4bf', selected);
  }

  function paintVault(ctx, vault, selected, time) {
    ctx.save();
    ctx.translate(vault.x, vault.y);
    var glow = ctx.createRadialGradient(0, 0, 6, 0, 0, vault.radius * 1.9);
    glow.addColorStop(0, vault.resolved ? 'rgba(45, 212, 191, 0.85)' : 'rgba(192, 132, 252, 0.85)');
    glow.addColorStop(0.5, 'rgba(245, 158, 11, 0.22)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, vault.radius * 1.9, 0, Math.PI * 2);
    ctx.fill();
    for (var ring = 0; ring < 3; ring++) {
      ctx.save();
      ctx.rotate(time * (ring % 2 === 0 ? 0.55 : -0.45) + ring * 0.8);
      ctx.strokeStyle = ring === 1 ? '#fbbf24' : '#c084fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, vault.radius * (0.95 - ring * 0.18), vault.radius * (0.42 + ring * 0.14), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 6 + Math.sin(time * 4) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    paintCaption(ctx, vault.x, vault.y + vault.radius + 22, vault.name,
      vault.resolved ? 'RESOLVED' : 'DEEP ANOMALY',
      vault.resolved ? '#34d399' : '#c084fc', selected);
  }

  function paintWreck(ctx, wreck, selected, time) {
    ctx.save();
    ctx.translate(wreck.x, wreck.y);
    ctx.rotate(-0.45 + Math.sin(time * 0.4) * 0.08);
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-20, -6);
    ctx.lineTo(14, -9);
    ctx.lineTo(22, 0);
    ctx.lineTo(10, 9);
    ctx.lineTo(-18, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!wreck.salvaged && Math.sin(time * 5) > 0) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(2, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    paintCaption(ctx, wreck.x, wreck.y + wreck.radius + 18, wreck.name,
      wreck.salvaged ? 'SALVAGED' : 'DISTRESS SIGNAL',
      wreck.salvaged ? '#64748b' : '#fbbf24', selected);
  }

  function paintDrones(ctx, cluster, time) {
    for (var i = 0; i < cluster.drones.length; i++) {
      var d = cluster.drones[i];
      if (!d.active) continue;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle + Math.PI * 0.5);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius + 12 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-10, -9);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-10, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function paintCaption(ctx, x, y, name, tag, tagColor, selected) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = selected ? '#ffffff' : '#cbd5e1';
    ctx.fillText(name, x, y);
    ctx.font = '700 9.5px ui-monospace, Menlo, monospace';
    ctx.fillStyle = tagColor;
    ctx.fillText(tag, x, y + 13);
    ctx.restore();
  }

  function paintVessel(ctx, game, time) {
    var vessel = game.vessel;

    for (var i = 0; i < vessel.sparks.length; i++) {
      var p = vessel.sparks[i];
      ctx.globalAlpha = Math.max(0, p.life / p.full);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * Math.max(0, p.life / p.full)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (vessel.navKey) {
      var target = null;
      for (var t = 0; t < game.cluster.sites.length; t++) {
        if (game.cluster.sites[t].key === vessel.navKey) { target = game.cluster.sites[t]; break; }
      }
      if (target) {
        ctx.save();
        ctx.setLineDash([7, 7]);
        ctx.strokeStyle = vessel.autopilot ? 'rgba(56, 189, 248, 0.55)' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(vessel.x, vessel.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(target.x, target.y, target.radius + 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (game.scan) {
      var scanTarget = null;
      for (var s = 0; s < game.cluster.sites.length; s++) {
        if (game.cluster.sites[s].key === game.scan.targetKey) { scanTarget = game.cluster.sites[s]; break; }
      }
      var frac = Math.min(1, game.scan.done / game.scan.span);
      if (scanTarget) {
        ctx.save();
        var waveR = 30 + ((time * 160) % 190);
        ctx.strokeStyle = 'rgba(45, 212, 191, ' + (1 - waveR / 220).toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(vessel.x, vessel.y, waveR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(vessel.x, vessel.y);
        ctx.lineTo(scanTarget.x, scanTarget.y);
        ctx.stroke();
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(scanTarget.x, scanTarget.y, scanTarget.radius + 18, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
        ctx.stroke();
        ctx.restore();
      }
    }

    /* The Kestrel: swept wings, pale hull, cyan canopy, thrust flame. */
    ctx.save();
    ctx.translate(vessel.x, vessel.y);
    ctx.rotate(vessel.angle);
    if (vessel.thrusting) {
      var flame = 18 + Math.sin(time * 40) * 5;
      var fg = ctx.createLinearGradient(-12, 0, -12 - flame, 0);
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(0.35, '#38bdf8');
      fg.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-11, -5);
      ctx.lineTo(-12 - flame, 0);
      ctx.lineTo(-11, 5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-10, -14);
    ctx.lineTo(-13, -10);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-13, 10);
    ctx.lineTo(-10, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-4, -7);
    ctx.lineTo(-12, -5);
    ctx.lineTo(-12, 5);
    ctx.lineTo(-4, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(5, 0, 5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (var q = 0; q < game.popups.length; q++) {
      var pop = game.popups[q];
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.full);
      ctx.font = '700 12px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  function paintWaypoints(ctx, game, camX, camY, w, h) {
    var vessel = game.vessel;
    var marks = [];
    if (vessel.navKey) {
      var t = null;
      for (var i = 0; i < game.cluster.sites.length; i++) {
        if (game.cluster.sites[i].key === vessel.navKey) { t = game.cluster.sites[i]; break; }
      }
      if (t) marks.push({ site: t, color: '#38bdf8' });
    } else {
      var near = null;
      var nearD = Infinity;
      var list = game.cluster.worlds.concat([game.cluster.vault]);
      for (var j = 0; j < list.length; j++) {
        var s = list[j];
        if ((s.kind === 'world' && s.charted) || (s.kind === 'anomaly' && s.resolved)) continue;
        var d = Math.hypot(s.x - vessel.x, s.y - vessel.y);
        if (d < nearD) { nearD = d; near = s; }
      }
      if (near) marks.push({ site: near, color: '#fbbf24' });
    }
    for (var k = 0; k < marks.length; k++) {
      var m = marks[k];
      var sx = m.site.x - camX + w * 0.5;
      var sy = m.site.y - camY + h * 0.5;
      if (sx >= 24 && sx <= w - 24 && sy >= 64 && sy <= h - 24) continue;
      var ang = Math.atan2(sy - h * 0.5, sx - w * 0.5);
      var ix = Math.max(48, Math.min(w - 48, w * 0.5 + Math.cos(ang) * (w * 0.45)));
      var iy = Math.max(84, Math.min(h - 84, h * 0.5 + Math.sin(ang) * (h * 0.43)));
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(ang);
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  /* The main space viewport, camera locked on the vessel. */
  function paintMain(canvas, game, time) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var cluster = game.cluster;
    var vessel = game.vessel;
    /* A staged camera shift (set by ?shot=start) slides the vessel off the
       title card so the ship stays visible in the screenshot frame. */
    var camX = vessel.x + (game.camShift ? game.camShift.x : 0);
    var camY = vessel.y + (game.camShift ? game.camShift.y : 0);

    paintBackdrop(ctx, cluster, camX, camY, w, h, time);
    paintGrid(ctx, camX, camY, w, h);

    ctx.save();
    ctx.translate(w * 0.5 - camX, h * 0.5 - camY);

    paintStar(ctx, cluster.star, time);
    for (var i = 0; i < cluster.depots.length; i++) {
      paintDepot(ctx, cluster.depots[i], vessel.navKey === cluster.depots[i].key, time);
    }
    var numbers = Survey.Vessel.flightNumbers(vessel);
    for (var j = 0; j < cluster.worlds.length; j++) {
      var world = cluster.worlds[j];
      var inReach = Math.hypot(vessel.x - world.x, vessel.y - world.y) <= world.radius + numbers.scanReach;
      paintWorld(ctx, world, vessel.navKey === world.key, inReach, time);
    }
    paintWreck(ctx, cluster.wreck, vessel.navKey === cluster.wreck.key, time);
    paintVault(ctx, cluster.vault, vessel.navKey === cluster.vault.key, time);
    paintDrones(ctx, cluster, time);
    paintVessel(ctx, game, time);

    ctx.restore();

    if (game.screen === 'playing') paintWaypoints(ctx, game, camX, camY, w, h);
  }

  /* One chart painter serves both the corner radar and the full atlas modal. */
  function paintChart(canvas, game, time, labelled) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var cluster = game.cluster;
    var vessel = game.vessel;
    var span = TUNE.clusterEdge * 1.06;
    var scale = Math.min(w, h) / (span * 2);
    var cx = w * 0.5;
    var cy = h * 0.5;

    ctx.fillStyle = '#040710';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1;
    [0.33, 0.66, 1.0].forEach(function (f) {
      ctx.beginPath();
      ctx.arc(cx, cy, span * f * scale, 0, Math.PI * 2);
      ctx.stroke();
    });

    /* Dashed ring: how far the fuel in the tank can still carry the ship. */
    var numbers = Survey.Vessel.flightNumbers(vessel);
    var reach = (vessel.fuel / (TUNE.burnMain * numbers.burnScale)) * numbers.topSpeed * 0.72;
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.beginPath();
    ctx.arc(cx + vessel.x * scale, cy + vessel.y * scale, reach * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(cx, cy, labelled ? 8 : 4.5, 0, Math.PI * 2);
    ctx.fill();

    if (vessel.navKey) {
      var target = null;
      for (var i = 0; i < cluster.sites.length; i++) {
        if (cluster.sites[i].key === vessel.navKey) { target = cluster.sites[i]; break; }
      }
      if (target) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx + vessel.x * scale, cy + vessel.y * scale);
        ctx.lineTo(cx + target.x * scale, cy + target.y * scale);
        ctx.stroke();
      }
    }

    for (var d = 0; d < cluster.depots.length; d++) {
      var depot = cluster.depots[d];
      var dx = cx + depot.x * scale;
      var dy = cy + depot.y * scale;
      ctx.fillStyle = '#2dd4bf';
      ctx.fillRect(dx - 3.5, dy - 3.5, 7, 7);
      if (labelled) {
        ctx.font = '600 10px ui-monospace, Menlo, monospace';
        ctx.fillStyle = '#2dd4bf';
        ctx.fillText(depot.name, dx + 8, dy + 3);
      }
    }

    for (var p = 0; p < cluster.worlds.length; p++) {
      var world = cluster.worlds[p];
      var wx = cx + world.x * scale;
      var wy = cy + world.y * scale;
      ctx.fillStyle = world.charted ? '#34d399' : (world.revealed ? '#38bdf8' : '#94a3b8');
      ctx.beginPath();
      ctx.arc(wx, wy, labelled ? 6.5 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      if (world.key === vessel.navKey) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(wx, wy, labelled ? 10 : 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (labelled) {
        ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
        ctx.fillStyle = world.charted ? '#a7f3d0' : '#e2e8f0';
        ctx.fillText(world.name + (world.charted ? ' ✓' : ''), wx + 10, wy + 4);
      }
    }

    var wreck = cluster.wreck;
    var rx = cx + wreck.x * scale;
    var ry = cy + wreck.y * scale;
    ctx.fillStyle = wreck.salvaged ? '#64748b' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(rx, ry, labelled ? 4.5 : 2.8, 0, Math.PI * 2);
    ctx.fill();
    if (labelled) {
      ctx.font = '600 10px ui-monospace, Menlo, monospace';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(wreck.name, rx + 8, ry + 3);
    }

    var vault = cluster.vault;
    var vx = cx + vault.x * scale;
    var vy = cy + vault.y * scale;
    ctx.fillStyle = vault.resolved ? '#34d399' : '#c084fc';
    ctx.beginPath();
    ctx.arc(vx, vy, (labelled ? 6 : 3.5) + Math.sin(time * 4) * 1.0, 0, Math.PI * 2);
    ctx.fill();
    if (labelled) {
      ctx.font = '700 11px ui-monospace, Menlo, monospace';
      ctx.fillStyle = '#e9d5ff';
      ctx.fillText(vault.name, vx + 10, vy + 4);
    }

    ctx.fillStyle = '#f43f5e';
    for (var q = 0; q < cluster.drones.length; q++) {
      var drone = cluster.drones[q];
      if (!drone.active) continue;
      ctx.fillRect(cx + drone.x * scale - 2, cy + drone.y * scale - 2, 4, 4);
    }

    ctx.save();
    ctx.translate(cx + vessel.x * scale, cy + vessel.y * scale);
    ctx.rotate(vessel.angle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  Survey.Painter = { paintMain: paintMain, paintChart: paintChart };
})(typeof globalThis !== 'undefined' ? globalThis : window);
