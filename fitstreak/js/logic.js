(function (root) {
  "use strict";
  var ACTIVITIES = ["Walking", "Running", "Cycling", "Sports", "Yoga", "Dancing", "Other"];
  var MAX_MINUTES = 1440;

  function pad(n) { return String(n).padStart(2, "0"); }
  function toISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function todayISO() { return toISO(new Date()); }
  function parseISO(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var p = s.split("-").map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    if (d.getFullYear() !== p[0] || d.getMonth() !== p[1] - 1 || d.getDate() !== p[2]) return null;
    return d;
  }
  function addDays(iso, n) { var d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
  function formatDate(iso) {
    var d = parseISO(iso); if (!d) return iso;
    return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }
  function newId() {
    return "a_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
  }

  // Validate raw form input. Returns { errors, value }.
  function validateActivity(input, today) {
    var errors = {}, value = {};
    var date = String(input.date == null ? "" : input.date).trim();
    if (!date) errors.date = "Please choose a date.";
    else if (!parseISO(date)) errors.date = "That date is not valid.";
    else if (date > today) errors.date = "Activity date cannot be in the future.";
    else if (date < "2000-01-01") errors.date = "Date is too far in the past (earliest 2000-01-01).";
    else value.date = date;

    var act = String(input.activity == null ? "" : input.activity).trim();
    if (!act) errors.activity = "Please select an activity.";
    else if (ACTIVITIES.indexOf(act) === -1) errors.activity = "Choose one of the listed activities.";
    else value.activity = act;

    var m = String(input.minutes == null ? "" : input.minutes).trim();
    if (!m) errors.minutes = "Minutes are required.";
    else if (!/^-?\d+(\.\d+)?$/.test(m)) errors.minutes = "Minutes must be a number.";
    else if (!/^\d+$/.test(m)) errors.minutes = (Number(m) <= 0) ? "Minutes must be greater than zero." : "Minutes must be a whole number.";
    else if (Number(m) <= 0) errors.minutes = "Minutes must be greater than zero.";
    else if (Number(m) > MAX_MINUTES) errors.minutes = "A single entry cannot exceed " + MAX_MINUTES + " minutes (24 hours).";
    else value.minutes = parseInt(m, 10);
    if (/^-/.test(m) && /^-?\d+(\.\d+)?$/.test(m)) errors.minutes = "Minutes cannot be negative or zero.";

    var e = String(input.energy == null ? "" : input.energy).trim();
    if (!e) errors.energy = "Please rate your energy from 1 to 5.";
    else if (!/^[1-5]$/.test(e)) errors.energy = "Energy rating must be a whole number from 1 to 5.";
    else value.energy = parseInt(e, 10);
    return { errors: errors, value: value, ok: Object.keys(errors).length === 0 };
  }

  // Drop anything malformed that came out of localStorage.
  function sanitizeRecords(list, today) {
    if (!Array.isArray(list)) return [];
    var seen = {}, out = [];
    list.forEach(function (r) {
      if (!r || typeof r !== "object") return;
      var v = validateActivity(r, today);
      if (!v.ok) return;
      var id = typeof r.id === "string" && r.id && !seen[r.id] ? r.id : newId();
      seen[id] = true;
      out.push({ id: id, date: v.value.date, activity: v.value.activity, minutes: v.value.minutes,
        energy: v.value.energy, sample: r.sample === true, createdAt: Number(r.createdAt) || 0 });
    });
    return out;
  }
  function sanitizeGoal(g) {
    var n = Number(g);
    return Number.isInteger(n) && n >= 1 && n <= 10080 ? n : 300;
  }

  function sortNewest(list) {
    return list.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }
  // Last 7 days = today + previous 6 calendar days.
  function weekRange(today) { return { start: addDays(today, -6), end: today }; }
  function inRange(r, a, b) { return r.date >= a && r.date <= b; }
  function weekRecords(list, today) { var w = weekRange(today); return list.filter(function (r) { return inRange(r, w.start, w.end); }); }
  function sumMinutes(list) { return list.reduce(function (s, r) { return s + r.minutes; }, 0); }
  function distinctDates(list) { var o = {}; list.forEach(function (r) { o[r.date] = 1; }); return Object.keys(o); }
  function byType(list) {
    var o = {}; ACTIVITIES.forEach(function (a) { o[a] = 0; });
    list.forEach(function (r) { o[r.activity] += r.minutes; });
    return o;
  }
  function dailyTotals(list, today) {
    var out = [];
    for (var i = 6; i >= 0; i--) {
      var d = addDays(today, -i);
      out.push({ date: d, minutes: sumMinutes(list.filter(function (r) { return r.date === d; })) });
    }
    return out;
  }
  function remaining(goal, total) { return Math.max(goal - total, 0); }
  function percent(goal, total) { return goal > 0 ? Math.min(100, Math.round(total / goal * 100)) : 0; }

  // No activity on today or the previous two calendar days.
  function isInactive(list, today) {
    var a = addDays(today, -2);
    return !list.some(function (r) { return inRange(r, a, today); });
  }
  function alerts(list, goal, today) {
    var out = [];
    if (isInactive(list, today)) out.push({ type: "warn", text: "No activity logged for 3 days. Time to move!" });
    var total = sumMinutes(weekRecords(list, today));
    var rem = remaining(goal, total);
    if (rem > 0) out.push({ type: "info", text: "You're " + rem + " minutes short of this week's goal." });
    else out.push({ type: "success", text: "Goal complete! You've reached " + total + " of " + goal + " minutes this week. Great work!" });
    return out;
  }
  function mostFrequent(list) {
    if (!list.length) return null;
    var c = {}, m = {};
    list.forEach(function (r) { c[r.activity] = (c[r.activity] || 0) + 1; m[r.activity] = (m[r.activity] || 0) + r.minutes; });
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || m[b] - m[a] || (a < b ? -1 : 1); })
      .map(function (k) { return { activity: k, count: c[k], minutes: m[k] }; })[0];
  }
  function achievements(list, goal, today) {
    var total = sumMinutes(weekRecords(list, today));
    return [
      { id: "first", icon: "👟", name: "First Step", desc: "Record your first activity.", unlocked: list.length >= 1 },
      { id: "star", icon: "⭐", name: "Consistency Star", desc: "Log activity on 3 different days.", unlocked: distinctDates(list).length >= 3 },
      { id: "crusher", icon: "🏆", name: "Goal Crusher", desc: "Reach your weekly target.", unlocked: goal > 0 && total >= goal },
      { id: "champ", icon: "🔥", name: "Active Champion", desc: "Record 10 activity entries.", unlocked: list.length >= 10 }
    ];
  }
  function filterRecords(list, f) {
    var q = (f.search || "").trim().toLowerCase();
    return list.filter(function (r) {
      if (f.category && f.category !== "all" && r.activity !== f.category) return false;
      if (f.from && r.date < f.from) return false;
      if (f.to && r.date > f.to) return false;
      if (q) {
        var hay = [r.activity, r.date, formatDate(r.date), r.minutes + " min", r.minutes, "energy " + r.energy].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }
  function sampleData(today) {
    var plan = [[0, "Walking", 35, 4], [1, "Running", 30, 3], [2, "Yoga", 40, 5], [4, "Cycling", 45, 4],
      [5, "Sports", 60, 5], [8, "Dancing", 30, 4], [10, "Walking", 25, 3]];
    return plan.map(function (p, i) {
      return { id: newId(), date: addDays(today, -p[0]), activity: p[1], minutes: p[2], energy: p[3], sample: true, createdAt: Date.now() + i };
    });
  }

  var api = { ACTIVITIES: ACTIVITIES, toISO: toISO, todayISO: todayISO, parseISO: parseISO, addDays: addDays, formatDate: formatDate,
    newId: newId, validateActivity: validateActivity, sanitizeRecords: sanitizeRecords, sanitizeGoal: sanitizeGoal,
    sortNewest: sortNewest, weekRange: weekRange, weekRecords: weekRecords, sumMinutes: sumMinutes, distinctDates: distinctDates,
    byType: byType, dailyTotals: dailyTotals, remaining: remaining, percent: percent, isInactive: isInactive, alerts: alerts,
    mostFrequent: mostFrequent, achievements: achievements, filterRecords: filterRecords, sampleData: sampleData };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.FitLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
