/* sound.js — all audio is synthesized live with WebAudio: oscillator tones
   plus filtered noise for the thruster. No audio files, no network.
   Everything no-ops quietly when WebAudio is missing or muted. */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});

  function makeSound() {
    var ctx = null;
    var silenced = false;
    var thrustBus = null;
    var thrustOsc = null;
    var noiseBuf = null;

    function buildNoise() {
      var len = Math.floor(ctx.sampleRate * 0.6);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      // Small linear congruential generator so the noise buffer is fixed.
      var s = 987654321;
      for (var i = 0; i < len; i++) {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        data[i] = s / 2147483648 - 1;
      }
      noiseBuf = buf;
    }

    function buildThruster() {
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      var filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;

      var osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 58;

      var oscLevel = ctx.createGain();
      oscLevel.gain.value = 0.22;

      var master = ctx.createGain();
      master.gain.value = 0;

      src.connect(filter);
      filter.connect(master);
      osc.connect(oscLevel);
      oscLevel.connect(master);
      master.connect(ctx.destination);

      src.start();
      osc.start();
      thrustBus = master;
      thrustOsc = osc;
    }

    function ensureCtx() {
      if (silenced) return null;
      if (!ctx) {
        var AC = scope.AudioContext || scope.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        buildNoise();
        buildThruster();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return ctx;
    }

    /* One short pitched blip, optionally sliding to another frequency. */
    function blip(from, to, dur, wave, vol, wait) {
      var c = ensureCtx();
      if (!c) return;
      var t0 = c.currentTime + (wait || 0);
      var osc = c.createOscillator();
      var gain = c.createGain();
      osc.type = wave || 'sine';
      osc.frequency.setValueAtTime(from, t0);
      if (to && to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol || 0.08, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    function arpeggio(notes, step, wave, vol) {
      for (var i = 0; i < notes.length; i++) {
        blip(notes[i], notes[i], 0.26, wave, vol, i * step);
      }
    }

    return {
      unlock: function () { ensureCtx(); },
      muted: function () { return silenced; },
      toggleMute: function () {
        silenced = !silenced;
        if (silenced && thrustBus && ctx) {
          thrustBus.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
        }
        return silenced;
      },
      setThrust: function (on, strength) {
        if (!ctx || !thrustBus) {
          if (thrustBus && ctx) thrustBus.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
          return;
        }
        var level = on ? Math.min(0.11, 0.05 + (strength || 1) * 0.05) : 0;
        thrustBus.gain.setTargetAtTime(silenced ? 0 : level, ctx.currentTime, 0.05);
        if (thrustOsc) {
          thrustOsc.frequency.setTargetAtTime(on ? 68 : 52, ctx.currentTime, 0.06);
        }
      },
      click: function () { blip(620, 780, 0.06, 'triangle', 0.05, 0); },
      scanPing: function (progress) {
        var base = 420 + (progress || 0) * 340;
        blip(base, base * 1.18, 0.14, 'sine', 0.055, 0);
      },
      discovery: function () {
        blip(523.25, 523.25, 0.14, 'triangle', 0.07, 0);
        blip(659.25, 659.25, 0.16, 'triangle', 0.07, 0.09);
        blip(783.99, 783.99, 0.24, 'sine', 0.08, 0.18);
        blip(1046.5, 1046.5, 0.34, 'sine', 0.07, 0.27);
      },
      upgrade: function () {
        blip(330, 440, 0.11, 'sawtooth', 0.045, 0);
        blip(440, 660, 0.14, 'triangle', 0.06, 0.09);
        blip(660, 880, 0.22, 'sine', 0.07, 0.19);
      },
      refuel: function () {
        blip(280, 560, 0.22, 'sine', 0.06, 0);
        blip(420, 740, 0.22, 'triangle', 0.05, 0.1);
      },
      alert: function () {
        blip(340, 220, 0.16, 'sawtooth', 0.06, 0);
        blip(340, 220, 0.16, 'sawtooth', 0.06, 0.2);
      },
      victory: function () { arpeggio([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.11, 'triangle', 0.075); },
      gameOver: function () {
        blip(260, 140, 0.35, 'sawtooth', 0.065, 0);
        blip(180, 72, 0.55, 'triangle', 0.075, 0.24);
      }
    };
  }

  Survey.Sound = { makeSound: makeSound };
})(typeof globalThis !== 'undefined' ? globalThis : window);
