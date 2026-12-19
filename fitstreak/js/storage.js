(function (root) {
  "use strict";
  var K_REC = "fitstreak.records.v1", K_GOAL = "fitstreak.goal.v1";
  var memory = {}; // fallback if localStorage is blocked
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return memory[k] || null; } }
  function set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { memory[k] = v; return false; } }
  function load(L) {
    var today = L.todayISO(), recovered = false, records = [], goal = 300;
    var raw = get(K_REC);
    if (raw) {
      try {
        var parsed = JSON.parse(raw);
        records = L.sanitizeRecords(parsed, today);
        if (!Array.isArray(parsed) || records.length !== parsed.length) recovered = true;
      } catch (e) { records = []; recovered = true; }
    }
    var g = get(K_GOAL);
    if (g !== null) { goal = L.sanitizeGoal(g); if (String(goal) !== String(g).trim()) recovered = true; }
    return { records: records, goal: goal, recovered: recovered };
  }
  function saveRecords(r) { return set(K_REC, JSON.stringify(r)); }
  function saveGoal(g) { return set(K_GOAL, String(g)); }
  root.FitStore = { load: load, saveRecords: saveRecords, saveGoal: saveGoal };
})(window);
