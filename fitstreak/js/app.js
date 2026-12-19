(function () {
  "use strict";
  var L = window.FitLogic, S = window.FitStore;
  var ICONS = { Walking: "🚶", Running: "🏃", Cycling: "🚴", Sports: "⚽", Yoga: "🧘", Dancing: "💃", Other: "✨" };
  var COLORS = { Walking: "#8b5cf6", Running: "#10b981", Cycling: "#38bdf8", Sports: "#f59e0b", Yoga: "#ec4899", Dancing: "#a3e635", Other: "#94a3b8" };
  var VIEWS = [["dashboard", "Dashboard", "📊"], ["add", "Add Activity", "➕"], ["history", "History", "🕘"],
    ["analytics", "Analytics", "📈"], ["goals", "My Goals", "🎯"], ["achievements", "Badges", "🏅"]];
  var NAMES = { dashboard: "Dashboard", add: "Add Activity", history: "Activity History", analytics: "Analytics", goals: "My Goals", achievements: "Achievements" };
  var state = { records: [], goal: 300, filters: { search: "", category: "all", from: "", to: "" }, view: "dashboard" };
  var charts = {}, editingId = null, deletingId = null, confirmCb = null, wasComplete = null;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function today() { return L.todayISO(); }

  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 3500);
  }
  function persist() { if (!S.saveRecords(state.records)) toast("Browser storage is unavailable; changes last only for this session."); }

  // ---------- navigation ----------
  function buildNav() {
    var html = VIEWS.map(function (v) {
      return '<a class="nav-link" href="#' + v[0] + '" data-v="' + v[0] + '"><span class="ic" aria-hidden="true">' + v[2] + "</span><span>" + v[1] + "</span></a>";
    }).join("");
    $("sideNav").innerHTML = html; $("bottomNav").innerHTML = html;
  }
  function route() {
    var h = (location.hash || "#dashboard").slice(1);
    state.view = NAMES[h] ? h : "dashboard";
    Object.keys(NAMES).forEach(function (k) { $("view-" + k).hidden = k !== state.view; });
    document.querySelectorAll(".nav-link").forEach(function (a) {
      var on = a.dataset.v === state.view; a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.title = NAMES[state.view] + " – FitStreak";
    render(); window.scrollTo(0, 0);
  }

  // ---------- form ----------
  function formHTML(p, withSubmit, label) {
    var acts = L.ACTIVITIES.map(function (a) { return '<option value="' + a + '">' + ICONS[a] + " " + a + "</option>"; }).join("");
    var en = [1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '">' + n + (n === 1 ? " – Drained" : n === 5 ? " – Energised" : "") + "</option>"; }).join("");
    function f(id, lab, ctl) { return '<div class="field" id="' + p + "-f-" + id + '"><label for="' + p + "-" + id + '">' + lab + "</label>" + ctl + '<div class="err" id="' + p + "-" + id + '-err" role="alert"></div></div>'; }
    return f("date", "Date", '<input type="date" id="' + p + '-date" required>') +
      f("activity", "Activity", '<select id="' + p + '-activity" required><option value="">Select an activity…</option>' + acts + "</select>") +
      f("minutes", "Minutes", '<input type="text" inputmode="numeric" autocomplete="off" id="' + p + '-minutes" placeholder="e.g. 30" required>') +
      f("energy", "Energy After (1–5)", '<select id="' + p + '-energy" required><option value="">Rate your energy…</option>' + en + "</select>") +
      '<div class="row"><button class="btn primary" type="submit">' + label + "</button>" + (withSubmit || "") + "</div>";
  }
  function readForm(p) {
    return { date: $(p + "-date").value, activity: $(p + "-activity").value, minutes: $(p + "-minutes").value, energy: $(p + "-energy").value };
  }
  function showErrors(p, errors) {
    ["date", "activity", "minutes", "energy"].forEach(function (k) {
      $(p + "-" + k + "-err").textContent = errors[k] || "";
      $(p + "-f-" + k).classList.toggle("invalid", !!errors[k]);
      $(p + "-" + k).setAttribute("aria-invalid", errors[k] ? "true" : "false");
    });
    var first = ["date", "activity", "minutes", "energy"].filter(function (k) { return errors[k]; })[0];
    if (first) $(p + "-" + first).focus();
  }
  function resetAddForm() {
    $("addForm").reset(); $("add-date").value = today(); $("add-date").max = today(); showErrors("add", {});
  }

  function onAdd(e) {
    e.preventDefault();
    var v = L.validateActivity(readForm("add"), today());
    showErrors("add", v.errors);
    if (!v.ok) { $("successMsg").hidden = true; return; }
    state.records.push({ id: L.newId(), date: v.value.date, activity: v.value.activity, minutes: v.value.minutes, energy: v.value.energy, sample: false, createdAt: Date.now() });
    persist(); resetAddForm();
    var m = $("successMsg"); m.hidden = false;
    m.textContent = "Saved! " + v.value.minutes + " min of " + v.value.activity + " on " + L.formatDate(v.value.date) + ".";
    renderAll();
  }
  function openEdit(id) {
    var r = state.records.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    editingId = id;
    $("editForm").innerHTML = formHTML("ed", '<button class="btn ghost" type="button" id="edCancel">Cancel</button>', "Save changes");
    $("ed-date").max = today(); $("ed-date").value = r.date; $("ed-activity").value = r.activity;
    $("ed-minutes").value = r.minutes; $("ed-energy").value = r.energy;
    $("edCancel").onclick = function () { $("editDlg").close(); };
    $("editDlg").showModal();
  }
  function onEdit(e) {
    e.preventDefault();
    var v = L.validateActivity(readForm("ed"), today());
    showErrors("ed", v.errors); if (!v.ok) return;
    state.records.forEach(function (r) {
      if (r.id === editingId) { r.date = v.value.date; r.activity = v.value.activity; r.minutes = v.value.minutes; r.energy = v.value.energy; }
    });
    persist(); $("editDlg").close(); toast("Activity updated."); renderAll();
  }
  function askDelete(id) {
    var r = state.records.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    deletingId = id;
    $("delText").textContent = r.minutes + " min of " + r.activity + " on " + L.formatDate(r.date) + " will be permanently removed.";
    $("delDlg").showModal();
  }
  function confirmBox(title, text, cb) {
    $("cTitle").textContent = title; $("cText").textContent = text; confirmCb = cb; $("confirmDlg").showModal();
  }

  // ---------- rendering ----------
  function recHTML(r, actions) {
    return '<div class="rec"><div class="ico" aria-hidden="true">' + ICONS[r.activity] + '</div><div class="meta"><b>' + esc(r.activity) +
      (r.sample ? '<span class="tag">Sample</span>' : "") + "</b><span>" + esc(L.formatDate(r.date)) + " · Energy " + r.energy + "/5</span></div>" +
      '<div class="acts"><span class="mins">' + r.minutes + " min</span>" +
      (actions ? '<button class="icon-btn" data-edit="' + r.id + '" aria-label="Edit ' + esc(r.activity) + " on " + r.date + '">✏️</button><button class="icon-btn" data-del="' + r.id + '" aria-label="Delete ' + esc(r.activity) + " on " + r.date + '">🗑️</button>' : "") +
      "</div></div>";
  }
  function emptyHTML(msg) {
    return '<div class="empty"><div class="big" aria-hidden="true">🏃</div><p>' + msg + '</p><a class="btn primary" href="#add" style="text-decoration:none;display:inline-block">Add activity</a><button class="btn ghost" data-sample type="button">Load sample data</button></div>';
  }
  function setBar(barId, wrapId, pct) { $(barId).style.width = pct + "%"; $(wrapId).setAttribute("aria-valuenow", pct); }

  function makeChart(key, canvasId, cfg) {
    if (!window.Chart) return;
    if (charts[key]) charts[key].destroy();
    charts[key] = new Chart($(canvasId), cfg);
  }
  function donutCfg(map) {
    var labels = Object.keys(map).filter(function (k) { return map[k] > 0; });
    return { type: "doughnut", data: { labels: labels, datasets: [{ data: labels.map(function (k) { return map[k]; }), backgroundColor: labels.map(function (k) { return COLORS[k]; }), borderColor: "#171d33", borderWidth: 3 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "bottom", labels: { color: "#cbd2e8", boxWidth: 12 } },
        tooltip: { callbacks: { label: function (c) { return " " + c.label + ": " + c.parsed + " min"; } } } } } };
  }

  function renderDashboard() {
    var t = today(), wk = L.weekRecords(state.records, t), total = L.sumMinutes(wk), pct = L.percent(state.goal, total);
    $("dTotal").textContent = total; $("dDays").textContent = L.distinctDates(wk).length;
    $("dGoal").textContent = state.goal; $("dProgText").textContent = total; $("dPct").textContent = pct + "% of weekly goal";
    setBar("dBar", "dBarWrap", pct);
    $("alerts").innerHTML = L.alerts(state.records, state.goal, t).map(function (a) { return '<div class="alert ' + a.type + '">' + (a.type === "success" ? "🎉 " : a.type === "warn" ? "⏰ " : "🎯 ") + esc(a.text) + "</div>"; }).join("");
    var gb = $("goalBanner"); gb.hidden = !(total >= state.goal);
    if (!gb.hidden) gb.textContent = "🎉 Weekly goal achieved! " + total + " / " + state.goal + " minutes.";
    var map = L.byType(wk), has = total > 0;
    $("donutEmpty").hidden = has; $("chartDonut").parentNode.hidden = !has;
    if (has) makeChart("donut", "chartDonut", donutCfg(map));
    var recent = L.sortNewest(state.records).slice(0, 5);
    $("recent").innerHTML = recent.length ? recent.map(function (r) { return recHTML(r, false); }).join("") : emptyHTML("No activities yet. Log your first one!");
  }
  function renderHistory() {
    var sel = $("fCat");
    if (!sel.options.length) sel.innerHTML = '<option value="all">All categories</option>' + L.ACTIVITIES.map(function (a) { return '<option value="' + a + '">' + a + "</option>"; }).join("");
    var all = L.sortNewest(state.records), list = L.sortNewest(L.filterRecords(state.records, state.filters));
    $("histCount").textContent = all.length ? "Showing " + list.length + " of " + all.length + " records" : "";
    if (!all.length) $("historyList").innerHTML = emptyHTML("You haven't saved any activities yet.");
    else if (!list.length) $("historyList").innerHTML = '<div class="empty"><div class="big" aria-hidden="true">🔍</div><p>No records match your filters.</p></div>';
    else $("historyList").innerHTML = list.map(function (r) { return recHTML(r, true); }).join("");
  }
  function renderAnalytics() {
    var t = today(), wk = L.weekRecords(state.records, t), total = L.sumMinutes(wk), days = L.distinctDates(wk).length;
    var all = state.records, allDays = L.distinctDates(all).length, mf = L.mostFrequent(all);
    var avgWeek = days ? Math.round(total / days) : 0, avgAll = allDays ? Math.round(L.sumMinutes(all) / allDays) : 0;
    function s(label, val, note) { return '<div class="card stat"><span class="label">' + label + "</span><strong>" + val + '</strong><span class="muted">' + note + "</span></div>"; }
    $("anStats").innerHTML = s("Weekly active minutes", total, "last 7 days") + s("Active days", days + " / 7", "this week · " + allDays + " all time") +
      s("Most frequent activity", mf ? ICONS[mf.activity] + " " + esc(mf.activity) : "—", mf ? mf.count + " entries · " + mf.minutes + " min" : "No records yet") +
      s("Avg minutes / active day", avgWeek, "this week · " + avgAll + " all time");
    var d = L.dailyTotals(all, t);
    makeChart("bar", "chartBar", { type: "bar", data: { labels: d.map(function (x) { var p = L.parseISO(x.date); return p.toLocaleDateString(undefined, { weekday: "short", day: "numeric" }); }),
      datasets: [{ label: "Minutes", data: d.map(function (x) { return x.minutes; }), backgroundColor: "#8b5cf6", borderRadius: 8 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { color: "#9aa3bd", precision: 0 }, grid: { color: "#2a3354" } }, x: { ticks: { color: "#9aa3bd" }, grid: { display: false } } } } });
    var map = L.byType(all), has = L.sumMinutes(all) > 0;
    $("donut2Empty").hidden = has; $("chartDonut2").parentNode.hidden = !has;
    if (has) makeChart("donut2", "chartDonut2", donutCfg(map));
  }
  function renderGoals() {
    var t = today(), total = L.sumMinutes(L.weekRecords(state.records, t)), pct = L.percent(state.goal, total);
    if (document.activeElement !== $("goalInput")) $("goalInput").value = state.goal;
    $("gCur").textContent = total + " min"; $("gRem").textContent = L.remaining(state.goal, total) + " min"; $("gPct").textContent = pct + "%";
    setBar("gBar", "gBarWrap", pct);
    var c = $("goalCelebrate"); c.hidden = !(total >= state.goal);
    if (!c.hidden) c.textContent = "🎉 Goal complete! You hit " + total + " of " + state.goal + " minutes this week.";
    var hasSample = state.records.some(function (r) { return r.sample; });
    $("clearSample").disabled = !hasSample; $("clearAll").disabled = !state.records.length;
  }
  function renderAch() {
    $("achList").innerHTML = L.achievements(state.records, state.goal, today()).map(function (a) {
      return '<div class="card badge' + (a.unlocked ? " on" : "") + '"><div class="ic" aria-hidden="true">' + a.icon + "</div><h3>" + a.name + "</h3><p>" + a.desc + '</p><div class="st">' + (a.unlocked ? "✓ Unlocked" : "🔒 Locked") + "</div></div>";
    }).join("");
  }
  function render() {
    var v = state.view;
    if (v === "dashboard") renderDashboard();
    if (v === "history") renderHistory();
    if (v === "analytics") renderAnalytics();
    if (v === "goals") renderGoals();
    if (v === "achievements") renderAch();
    if (v === "add" && !$("add-date").value) resetAddForm();
  }
  function renderAll() {
    var t = today(), total = L.sumMinutes(L.weekRecords(state.records, t)), done = total >= state.goal;
    if (wasComplete === false && done) toast("🎉 Weekly goal reached!");
    wasComplete = done; render();
  }

  // ---------- events ----------
  function bind() {
    $("addForm").innerHTML = formHTML("add", "", "Save activity");
    $("editForm").addEventListener("submit", onEdit);
    $("addForm").addEventListener("submit", onAdd);
    $("addForm").addEventListener("input", function () { $("successMsg").hidden = true; });
    $("fSearch").addEventListener("input", function (e) { state.filters.search = e.target.value; renderHistory(); });
    $("fCat").addEventListener("change", function (e) { state.filters.category = e.target.value; renderHistory(); });
    $("fFrom").addEventListener("change", function (e) { state.filters.from = e.target.value; renderHistory(); });
    $("fTo").addEventListener("change", function (e) { state.filters.to = e.target.value; renderHistory(); });
    $("fReset").addEventListener("click", function () {
      state.filters = { search: "", category: "all", from: "", to: "" };
      $("fSearch").value = ""; $("fCat").value = "all"; $("fFrom").value = ""; $("fTo").value = ""; renderHistory();
    });
    document.addEventListener("click", function (e) {
      var ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]"), sm = e.target.closest("[data-sample]");
      if (ed) openEdit(ed.dataset.edit);
      if (del) askDelete(del.dataset.del);
      if (sm) loadSample();
    });
    $("delNo").onclick = function () { $("delDlg").close(); };
    $("delYes").onclick = function () {
      state.records = state.records.filter(function (r) { return r.id !== deletingId; });
      persist(); $("delDlg").close(); toast("Activity deleted."); renderAll();
    };
    $("cNo").onclick = function () { $("confirmDlg").close(); };
    $("cYes").onclick = function () { $("confirmDlg").close(); if (confirmCb) confirmCb(); };
    $("goalForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var raw = $("goalInput").value.trim(), n = Number(raw), err = "";
      if (!raw) err = "Enter a goal in minutes.";
      else if (!/^\d+$/.test(raw)) err = "Goal must be a positive whole number.";
      else if (n < 1 || n > 10080) err = "Goal must be between 1 and 10,080 minutes (one week).";
      $("goalErr").textContent = err; $("goalInput").setAttribute("aria-invalid", err ? "true" : "false");
      if (err) { $("goalSaved").textContent = ""; return; }
      state.goal = n; S.saveGoal(n); $("goalSaved").textContent = "Goal saved ✓";
      setTimeout(function () { $("goalSaved").textContent = ""; }, 2500); renderAll();
    });
    $("loadSample").onclick = loadSample;
    $("clearSample").onclick = function () {
      confirmBox("Clear sample data?", "Only entries tagged “Sample” will be removed.", function () {
        state.records = state.records.filter(function (r) { return !r.sample; }); persist(); toast("Sample data cleared."); renderAll();
      });
    };
    $("clearAll").onclick = function () {
      confirmBox("Delete all data?", "All saved activities will be permanently removed. Your goal is kept.", function () {
        state.records = []; persist(); toast("All activities deleted."); renderAll();
      });
    };
    window.addEventListener("hashchange", route);
    window.addEventListener("focus", render);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) render(); });
    window.addEventListener("storage", function () { init(true); });
    window.addEventListener("resize", function () { Object.keys(charts).forEach(function (k) { charts[k] && charts[k].resize(); }); });
  }
  function loadSample() {
    if (state.records.some(function (r) { return r.sample; })) { toast("Sample data is already loaded."); return; }
    state.records = state.records.concat(L.sampleData(today())); persist(); toast("Sample data loaded (tagged “Sample”)."); renderAll();
  }
  function init(reload) {
    var d = S.load(L); state.records = d.records; state.goal = d.goal;
    if (d.recovered && !reload) toast("Some saved data was invalid and was safely ignored.");
    if (reload) renderAll();
  }
  buildNav(); bind(); init(false);
  wasComplete = L.sumMinutes(L.weekRecords(state.records, today())) >= state.goal;
  route();
})();
