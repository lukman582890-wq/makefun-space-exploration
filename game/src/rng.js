/* rng.js — deterministic randomness for the whole expedition.
   xmur3 turns any seed string into four 32-bit words; sfc32 turns those
   into a stream of numbers in [0, 1). Same seed, same cluster, every run.
   Nothing in the game ever calls Math.random(). */
(function (scope) {
  'use strict';

  var Survey = scope.Survey || (scope.Survey = {});

  function xmur3(text) {
    var h = 1779033703 ^ text.length;
    for (var i = 0; i < text.length; i++) {
      h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return (h ^= h >>> 16) >>> 0;
    };
  }

  function sfc32(a, b, c, d) {
    return function () {
      a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
      var t = (a + b | 0) + d | 0;
      d = d + 1 | 0;
      a = b ^ b >>> 9;
      b = c + (c << 3) | 0;
      c = c << 21 | c >>> 11;
      c = c + t | 0;
      return (t >>> 0) / 4294967296;
    };
  }

  /* Build a small random-number toolkit bound to one seed string. */
  function makeRng(seedText) {
    var seed = String(seedText == null || seedText === '' ? Survey.TUNE.seedDefault : seedText);
    var scramble = xmur3(seed);
    var next = sfc32(scramble(), scramble(), scramble(), scramble());

    function range(lo, hi) { return lo + (hi - lo) * next(); }
    function whole(lo, hi) { return Math.floor(lo + (hi - lo + 1) * next()); }
    function pick(list) { return list[Math.floor(next() * list.length)]; }
    function chance(p) { return next() < p; }

    function shuffle(list) {
      var copy = list.slice();
      for (var i = copy.length - 1; i > 0; i--) {
        var j = Math.floor(next() * (i + 1));
        var tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    }

    return {
      seed: seed,
      next: next,
      range: range,
      whole: whole,
      pick: pick,
      chance: chance,
      shuffle: shuffle
    };
  }

  Survey.Rng = { makeRng: makeRng };
})(typeof globalThis !== 'undefined' ? globalThis : window);
