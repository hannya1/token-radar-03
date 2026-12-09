// Launch Aperture dashboard — renders window.LAUNCH_APERTURE_DATA.
// Static and offline: no fetch, no network. All numbers come from data.js.
(function () {
  "use strict";
  var DATA = window.LAUNCH_APERTURE_DATA || { board: { rows: [] }, dossier: {} };
  var board = DATA.board;
  var dossier = DATA.dossier || {};
  var rows = board.rows || [];

  function $(id) { return document.getElementById(id); }
  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var abs = Math.abs(n);
    if (abs >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (abs >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    if (abs >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
    return "$" + n.toFixed(0);
  }
  function moneyFull(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return "$" + Math.round(n).toLocaleString("en-US");
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // ---- KPI strip ---------------------------------------------------------
  var kpis = [
    [board.count + " ranked", "protocols on the board"],
    [money(board.totals ? board.totals.implied_value_usd : 0), "total implied value"],
    [money(board.totals ? board.totals.tvl_usd : 0), "board TVL"],
    [(board.verdicts ? board.verdicts.FARM : 0) + " FARM", "worth farming now"],
    [(board.watchlist_in_board || 0) + "/" + (board.watchlist_total || 0), "watchlist covered"],
    ["x" + ((dossier.size_curve && dossier.size_curve.held_out && dossier.size_curve.held_out.median_miss_x) || "—"), "held-out median miss"],
  ];
  $("kpis").innerHTML = kpis.map(function (k) {
    return '<div class="kpi"><div class="kpi-v">' + esc(k[0]) + '</div><div class="kpi-l">' + esc(k[1]) + "</div></div>";
  }).join("");

  // ---- tabs --------------------------------------------------------------
  document.querySelectorAll(".tabs button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".tabs button").forEach(function (b) { b.classList.remove("active"); });
      document.querySelectorAll(".tab").forEach(function (t) { t.classList.remove("active"); });
      btn.classList.add("active");
      $("tab-" + btn.getAttribute("data-tab")).classList.add("active");
    });
  });

  // ---- filters -----------------------------------------------------------
  var categories = Array.from(new Set(rows.map(function (r) { return r.category; }))).sort();
  var chains = Array.from(new Set(rows.flatMap(function (r) { return r.chains || []; }))).sort();
  categories.forEach(function (c) {
    var o = document.createElement("option"); o.value = c; o.textContent = c;
    $("f-category").appendChild(o);
  });
  chains.forEach(function (c) {
    var o = document.createElement("option"); o.value = c; o.textContent = c;
    $("f-chain").appendChild(o);
  });

  var sortKey = "rank";
  var sortDir = 1;
  function filteredRows() {
    var v = $("f-verdict").value;
    var c = $("f-category").value;
    var ch = $("f-chain").value;
    var q = $("f-search").value.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (v && r.verdict !== v) return false;
      if (c && r.category !== c) return false;
      if (ch && !(r.chains || []).includes(ch)) return false;
      if (q && (r.name + " " + r.slug).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    out.sort(function (a, b) {
      var av = a[sortKey], bv = b[sortKey];
      if (typeof av === "string") return sortDir * av.localeCompare(bv);
      return sortDir * ((av || 0) - (bv || 0));
    });
    return out;
  }

  function renderBoard() {
    var list = filteredRows();
    $("board-count").textContent = list.length + " of " + rows.length + " protocols shown";
    $("board-body").innerHTML = list.map(function (r) {
      return "<tr data-slug=\"" + esc(r.slug) + "\">" +
        "<td class=\"num\">" + r.rank + "</td>" +
        "<td><strong>" + esc(r.name) + "</strong><br><span style=\"color:var(--muted);font-size:12px\">" + esc(r.slug) + "</span></td>" +
        "<td>" + esc(r.category) + "</td>" +
        "<td class=\"num\">" + money(r.tvl_usd) + "</td>" +
        "<td class=\"num\">" + money(r.implied_value_usd) + "</td>" +
        "<td class=\"num\">" + Math.round(r.odds * 100) + "%</td>" +
        "<td><span class=\"badge " + r.verdict + "\">" + r.verdict + "</span></td>" +
        "<td class=\"num\">" + (r.net_per_hour_usd >= 0 ? "+" : "") + "$" + r.net_per_hour_usd.toFixed(2) + "</td></tr>";
    }).join("");
    document.querySelectorAll("#board-body tr").forEach(function (tr) {
      tr.addEventListener("click", function () { showDetail(tr.getAttribute("data-slug")); });
    });
    // Almost there: closest MARGINAL rows when the FARM filter is on.
    var almost = $("almost");
    if ($("f-verdict").value === "FARM") {
      var near = rows
        .filter(function (r) { return r.verdict === "MARGINAL"; })
        .sort(function (a, b) { return b.net_per_hour_usd - a.net_per_hour_usd; })
        .slice(0, 3);
      almost.innerHTML = "<h3>Almost there — the closest in-between rows</h3><ul>" +
        near.map(function (r) {
          return "<li><strong>" + esc(r.name) + "</strong> — net $" + r.net_per_hour_usd.toFixed(2) +
            "/h, needs $" + (100 - r.net_per_hour_usd).toFixed(2) + "/h more to reach the $100/h FARM line.</li>";
        }).join("") + "</ul>";
    } else {
      almost.innerHTML = "";
    }
  }
  ["f-verdict", "f-category", "f-chain"].forEach(function (id) {
    $(id).addEventListener("change", renderBoard);
  });
  $("f-search").addEventListener("input", renderBoard);
  document.querySelectorAll("#board-table th").forEach(function (th) {
    th.addEventListener("click", function () {
      var k = th.getAttribute("data-sort");
      if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; }
      renderBoard();
    });
  });

  // ---- exports -----------------------------------------------------------
  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  $("export-csv").addEventListener("click", function () {
    var head = "rank,slug,name,category,tvl_usd,implied_value_usd,odds,verdict,net_per_hour_usd";
    var lines = filteredRows().map(function (r) {
      return [r.rank, r.slug, '"' + r.name + '"', '"' + r.category + '"', r.tvl_usd, r.implied_value_usd, r.odds, r.verdict, r.net_per_hour_usd].join(",");
    });
    download("launch-aperture-board.csv", head + "\n" + lines.join("\n"), "text/csv");
  });
  $("export-json").addEventListener("click", function () {
    download("launch-aperture-board.json", JSON.stringify(filteredRows(), null, 2), "application/json");
  });

  // ---- scatter -----------------------------------------------------------
  (function renderScatter() {
    var svg = $("scatter-svg");
    var W = 720, H = 360, pad = 44;
    var xs = rows.map(function (r) { return Math.log10(Math.max(1, r.tvl_usd)); });
    var ys = rows.map(function (r) { return Math.log10(Math.max(1, r.implied_value_usd)); });
    var x0 = Math.min.apply(null, xs) - 0.2, x1 = Math.max.apply(null, xs) + 0.2;
    var y0 = Math.min.apply(null, ys) - 0.2, y1 = Math.max.apply(null, ys) + 0.2;
    function X(v) { return pad + ((v - x0) / (x1 - x0)) * (W - 2 * pad); }
    function Y(v) { return H - pad - ((v - y0) / (y1 - y0)) * (H - 2 * pad); }
    var s = "";
    s += '<line x1="' + pad + '" y1="' + (H - pad) + '" x2="' + (W - pad) + '" y2="' + (H - pad) + '" stroke="#22303f"/>';
    s += '<line x1="' + pad + '" y1="' + pad + '" x2="' + pad + '" y2="' + (H - pad) + '" stroke="#22303f"/>';
    // Size curve at 50% odds, using the full-sample OLS fit from the dossier.
    var curve = (DATA.dossier || {}).size_curve || {};
    var intercept = curve.intercept !== undefined ? curve.intercept : 6.965;
    var slope = curve.slope !== undefined ? curve.slope : 0.522;
    var cx0 = Math.pow(10, x0), cx1 = Math.pow(10, x1);
    var cy0 = Math.log10(Math.exp(intercept + slope * Math.log(cx0)) * 0.5);
    var cy1 = Math.log10(Math.exp(intercept + slope * Math.log(cx1)) * 0.5);
    s += '<line x1="' + X(x0) + '" y1="' + Y(cy0) + '" x2="' + X(x1) + '" y2="' + Y(cy1) + '" stroke="#2dd4bf" stroke-dasharray="5 4"/>';
    rows.forEach(function (r) {
      var col = r.verdict === "FARM" ? "#2dd4bf" : r.verdict === "MARGINAL" ? "#f59e0b" : "#f87171";
      s += '<circle cx="' + X(Math.log10(Math.max(1, r.tvl_usd))).toFixed(1) + '" cy="' + Y(Math.log10(Math.max(1, r.implied_value_usd))).toFixed(1) + '" r="3" fill="' + col + '"><title>' + esc(r.name) + " — " + money(r.implied_value_usd) + "</title></circle>";
    });
    s += '<text x="' + (W / 2) + '" y="' + (H - 10) + '" fill="#8fa3b3" font-size="12" text-anchor="middle">log TVL</text>';
    s += '<text x="14" y="' + (H / 2) + '" fill="#8fa3b3" font-size="12" text-anchor="middle" transform="rotate(-90 14 ' + (H / 2) + ')">log implied</text>';
    svg.innerHTML = s;
  })();

  // ---- detail view -------------------------------------------------------
  function neighbours(row) {
    var i = rows.findIndex(function (r) { return r.slug === row.slug; });
    var out = [];
    if (i > 0) out.push(rows[i - 1]);
    out.push(row);
    if (i < rows.length - 1) out.push(rows[i + 1]);
    return out;
  }
  function showDetail(slug) {
    var row = rows.find(function (r) { return r.slug === slug; });
    if (!row) return;
    var chain = (row.chains && row.chains[0]) || "Ethereum";
    var comp = (DATA.comps || []).filter(function (c) { return c.category === row.category; }).slice(0, 6);
    var body = $("detail-body");
    body.innerHTML =
      "<h2>" + esc(row.name) + " <span class=\"badge " + row.verdict + "\">" + row.verdict + "</span></h2>" +
      "<p class=\"hint\">" + esc(row.category) + " · " + esc((row.chains || []).join(", ")) + " · rank #" + row.rank + " of " + rows.length + "</p>" +
      "<div class=\"grid\">" +
      "<div class=\"cell\"><div class=\"l\">TVL</div><div class=\"v\">" + moneyFull(row.tvl_usd) + "</div></div>" +
      "<div class=\"cell\"><div class=\"l\">Curve value</div><div class=\"v\">" + moneyFull(row.curve_usd) + "</div></div>" +
      "<div class=\"cell\"><div class=\"l\">Launch odds</div><div class=\"v\">" + Math.round(row.odds * 100) + "%</div></div>" +
      "<div class=\"cell\"><div class=\"l\">Implied value</div><div class=\"v\">" + moneyFull(row.implied_value_usd) + "</div></div>" +
      "<div class=\"cell\"><div class=\"l\">Implied range (P25–P75)</div><div class=\"v\">" + money(row.implied_low_usd) + " – " + money(row.implied_high_usd) + "</div></div>" +
      "<div class=\"cell\"><div class=\"l\">Net / hour</div><div class=\"v\">$" + row.net_per_hour_usd.toFixed(2) + "</div></div>" +
      "</div>" +
      "<h3>Value arithmetic</h3>" +
      "<p>Implied = curve × odds = " + moneyFull(row.curve_usd) + " × " + Math.round(row.odds * 100) + "% = <strong>" + moneyFull(row.implied_value_usd) + "</strong>. " +
      "The range multiplies the curve by the held-out P25–P75 actual-to-predicted ratios, then by odds.</p>" +
      "<h3>Side-by-side</h3>" +
      "<table><thead><tr><th>#</th><th>Protocol</th><th>TVL</th><th>Implied</th><th>Verdict</th></tr></thead><tbody>" +
      neighbours(row).map(function (n) {
        return "<tr><td class=\"num\">" + n.rank + "</td><td>" + esc(n.name) + "</td><td class=\"num\">" + money(n.tvl_usd) + "</td><td class=\"num\">" + money(n.implied_value_usd) + "</td><td><span class=\"badge " + n.verdict + "\">" + n.verdict + "</span></td></tr>";
      }).join("") + "</tbody></table>" +
      "<h3>Priced peers — what the market already pays</h3>" +
      (comp.length ? "<table><thead><tr><th>Peer</th><th>TVL</th><th>Actual cap</th><th>Curve says</th><th>Miss</th></tr></thead><tbody>" +
        comp.map(function (c) {
          return "<tr><td>" + esc(c.name) + "</td><td class=\"num\">" + money(c.tvl_usd) + "</td><td class=\"num\">" + money(c.mcap_usd) + "</td><td class=\"num\">" + money(c.curve_usd) + "</td><td class=\"num\">x" + c.miss_x.toFixed(2) + "</td></tr>";
        }).join("") + "</tbody></table>" : "<p class=\"hint\">No priced peer in this category in the snapshot.</p>") +
      "<h3>Dial the farm</h3>" +
      "<div class=\"whatif\">" +
      "<label>Drop share: <span id=\"wi-share-v\">7.5%</span><input id=\"wi-share\" type=\"range\" min=\"3\" max=\"15\" step=\"0.5\" value=\"7.5\"></label>" +
      "<label>Farmers sharing the pool: <span id=\"wi-farmers-v\">2,000</span><input id=\"wi-farmers\" type=\"range\" min=\"500\" max=\"10000\" step=\"500\" value=\"2000\"></label>" +
      "<label>Deposit: $<span id=\"wi-deposit-v\">100</span><input id=\"wi-deposit\" type=\"range\" min=\"50\" max=\"1000\" step=\"50\" value=\"100\"></label>" +
      "<p id=\"wi-out\"></p></div>" +
      "<h3>Ten-step farm route — $28 gas, 2.25 h, 12 weeks</h3>" +
      "<ol>" + row.farm_steps.map(function (s) {
        return "<li>" + esc(s) + "</li>";
      }).join("") + "</ol>";
    $("detail").hidden = false;
    $("detail").scrollIntoView();

    function whatIf() {
      var share = parseFloat($("wi-share").value) / 100;
      var farmers = parseFloat($("wi-farmers").value);
      var deposit = parseFloat($("wi-deposit").value);
      $("wi-share-v").textContent = $("wi-share").value + "%";
      $("wi-farmers-v").textContent = farmers.toLocaleString("en-US");
      $("wi-deposit-v").textContent = deposit;
      var drop = (row.implied_value_usd * share / farmers) * (deposit / 100);
      var net = drop - 28;
      var perHour = net / 2.25;
      var verdict = perHour >= 100 ? "FARM" : perHour >= 0 ? "MARGINAL" : "SKIP";
      $("wi-out").innerHTML = "At these dials: drop <strong>" + moneyFull(drop) + "</strong>, net <strong>" + moneyFull(net) +
        "</strong>, net/hour <strong>$" + perHour.toFixed(2) + "</strong> — verdict <strong>" + verdict + "</strong>. " +
        "Break-even drop share: <strong>" + ((28 / (row.implied_value_usd / farmers)) * 100).toFixed(1) + "%</strong>.";
    }
    ["wi-share", "wi-farmers", "wi-deposit"].forEach(function (id) {
      $(id).addEventListener("input", whatIf);
    });
    whatIf();
  }
  $("detail-close").addEventListener("click", function () { $("detail").hidden = true; });

  // ---- live tokens tab ---------------------------------------------------
  (function renderLive() {
    var comps = DATA.comps || [];
    if (!comps.length) {
      $("live-body").innerHTML = "<p class=\"hint\">Priced comps are listed in the dossier.</p>";
      return;
    }
    var sorted = comps.slice().sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
    $("live-body").innerHTML = "<table><thead><tr><th>Protocol</th><th>Category</th><th>TVL</th><th>Actual cap</th><th>Curve says</th><th>Miss</th></tr></thead><tbody>" +
      sorted.map(function (c) {
        return "<tr><td>" + esc(c.name) + "</td><td>" + esc(c.category) + "</td><td class=\"num\">" + money(c.tvl_usd) + "</td><td class=\"num\">" + money(c.mcap_usd) + "</td><td class=\"num\">" + money(c.curve_usd) + "</td><td class=\"num\">x" + c.miss_x.toFixed(2) + "</td></tr>";
      }).join("") + "</tbody></table>";
  })();

  // ---- proof & checks tab ------------------------------------------------
  (function renderModel() {
    var sc = dossier.size_curve || {};
    var ho = sc.held_out || {};
    var od = dossier.odds || {};
    var ov = od.validation || {};
    var fm = dossier.farm || {};
    var second = ov.holdout || {};
    var sizeSecond = ho.second_split || {};
    function metric(v) { return typeof v === "number" && isFinite(v) ? v.toFixed(6) : "—"; }
    function vector(v) { return (v || []).map(metric).join(", ") || "—"; }
    $("model-body").innerHTML =
      "<h3>Value signals — kept and dropped</h3>" +
      "<table><tbody>" +
      "<tr><td>Size curve (log TVL → log mcap)</td><td>Kept — OLS on " + (sc.n_comps || 0) + " priced comps: log(mcap) = " + (sc.intercept || "—") + " + " + (sc.slope || "—") + " · log(TVL)</td></tr>" +
      "<tr><td>Category intercepts</td><td>Kept — ridge shrinkage toward the global log-odds</td></tr>" +
      "<tr><td>Log age, chain count, signed 7-day change, missing-date flag</td><td>Kept — inside the odds blend</td></tr>" +
      "<tr><td>Flat 0.25× TVL multiple</td><td>Dropped — held-out median miss x" + (ho.flat_025x_median_miss_x || "—") + " vs curve x" + (ho.median_miss_x || "—") + "</td></tr>" +
      "</tbody></table>" +
      "<h3>Launch odds blend</h3>" +
      "<table><tbody>" +
      "<tr><td>Form</td><td>Logistic regression, outcome = already has a token symbol</td></tr>" +
      "<tr><td>Features</td><td>" + ((od.features || []).map(esc).join("; ")) + "</td></tr>" +
      "<tr><td>Weights</td><td class=\"num\">" + vector(od.weights) + "</td></tr>" +
      "<tr><td>5-fold CV Brier / AUC</td><td class=\"num\">" + metric(ov.brier) + " / " + metric(ov.auc) + " (constant Brier / AUC " + metric(ov.constant_baseline_brier) + " / " + metric(ov.constant_baseline_auc) + ")</td></tr>" +
      "<tr><td>80/20 holdout Brier / AUC</td><td class=\"num\">" + metric(second.brier) + " / " + metric(second.auc) + " (constant Brier / AUC " + metric(second.constant_baseline_brier) + " / " + metric(second.constant_baseline_auc) + ")</td></tr>" +
      "<tr><td>Training feature means</td><td>" + vector(od.means) + "</td></tr>" +
      "<tr><td>Training feature scales</td><td>" + vector(od.scales) + "</td></tr>" +
      "<tr><td>Category / feature ridge</td><td>" + (od.penalties ? metric(od.penalties.category) + " / " + metric(od.penalties.feature) : "—") + "</td></tr>" +
      "<tr><td>Category intercepts</td><td>" + (Object.keys(od.category_intercepts || {}).map(function (c) { return esc(c) + ": " + metric(od.category_intercepts[c]); }).join("; ") || "—") + "</td></tr>" +
      "</tbody></table>" +
      "<h3>Band honesty</h3>" +
      "<table><tbody>" +
      "<tr><td>Held-out test set</td><td class=\"num\">" + (ho.n_test || 0) + " comps (every 5th by TVL)</td></tr>" +
      "<tr><td>Median miss</td><td class=\"num\">x" + (ho.median_miss_x || "—") + "</td></tr>" +
      "<tr><td>Every-fifth split: OLS / Huber miss</td><td>×" + metric(ho.ols_median_miss_x) + " / ×" + metric(ho.huber_median_miss_x) + "</td></tr>" +
      "<tr><td>Separate 80/20 split: OLS / Huber miss (seed 20261114)</td><td>×" + metric(sizeSecond.ols_median_miss_x) + " / ×" + metric(sizeSecond.huber_median_miss_x) + "</td></tr>" +
      "<tr><td>P25–P75 range factors</td><td class=\"num\">x" + (ho.ratio_p25 || "—") + " – x" + (ho.ratio_p75 || "—") + "</td></tr>" +
      "<tr><td>Measured coverage of the P25–P75 band</td><td class=\"num\">" + (ho.coverage_p25_p75 !== undefined ? Math.round(ho.coverage_p25_p75 * 100) + "%" : "—") + " (target 50%)</td></tr>" +
      "</tbody></table>" +
      "<h3>Farm economics</h3>" +
      "<table><tbody>" +
      "<tr><td>Drop share / farmers / deposit</td><td class=\"num\">" + ((fm.drop_share || 0) * 100) + "% / " + (fm.farmers || 0).toLocaleString("en-US") + " / $" + (fm.deposit_usd || 0) + "</td></tr>" +
      "<tr><td>Gas / hours / weeks</td><td class=\"num\">$" + (fm.gas_usd || 0) + " / " + (fm.hours || 0) + " h / " + (fm.weeks || 0) + " weeks</td></tr>" +
      "<tr><td>Verdicts</td><td class=\"num\">" + (fm.verdicts ? fm.verdicts.FARM + " FARM / " + fm.verdicts.MARGINAL + " MARGINAL / " + fm.verdicts.SKIP + " SKIP" : "—") + "</td></tr>" +
      "</tbody></table>" +
      "<h3>Accounting</h3>" +
      "<p>" + (dossier.accounting ? dossier.accounting.total_protocols + " protocols = " + dossier.accounting.ranked + " ranked + " + dossier.accounting.set_aside + " pre-token set aside + " + dossier.accounting.token_bearing + " token-bearing." : "") + "</p>" +
      "<h3>Method notes</h3><ul>" + ((dossier.method_notes || []).map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("")) + "</ul>";
  })();

  renderBoard();

  // Deep links for screenshots: #detail-<slug> opens a row, #filter-FARM
  // pre-selects the FARM filter.
  var hash = window.location.hash || "";
  if (hash.indexOf("#detail-") === 0) {
    // Screenshot mode: hide everything above the detail so it sits at the top.
    document.body.classList.add("shot-detail");
    showDetail(hash.slice("#detail-".length));
  } else if (hash === "#filter-FARM") {
    $("f-verdict").value = "FARM";
    renderBoard();
  }
})();
