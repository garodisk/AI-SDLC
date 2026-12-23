// Sample data and small renderers shared by the three mockups, so their figures match.
// Today is Wednesday 23 December 2026. Every figure here follows docs/spec.md.
(function () {
  const M = (window.Mock = {});

  M.todayLong = 'Wednesday 23 December 2026';

  // Stage colours from spec.md: fill, ~18% tint for chips, text shade for text.
  M.stages = [
    { key: 'New', fill: '#118AB2', tint: '#D4EAF1', text: '#0E7699', prob: 10 },
    { key: 'Qualified', fill: '#FFC145', tint: '#FFF4DE', text: '#896825', prob: 25 },
    { key: 'Proposal', fill: '#F78C6B', tint: '#FEEAE4', text: '#A05A45', prob: 50 },
    { key: 'Negotiation', fill: '#073B4C', tint: '#D2DCDF', text: '#073B4C', prob: 75 },
    { key: 'Won', fill: '#06D6A0', tint: '#D2F8EE', text: '#037C5C', prob: 100 },
    { key: 'Lost', fill: '#B7C5CA', tint: '#EEF2F3', text: '#4E6A74', prob: 0 },
  ];
  M.stage = (k) => M.stages.find((s) => s.key === k);
  M.openStages = M.stages.slice(0, 4);

  M.money = (n) => '$' + Math.round(n).toLocaleString('en-US');
  M.short = (n) =>
    n >= 1e6 ? '$' + (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'm' : n >= 1000 ? '$' + Math.round(n / 1000) + 'k' : '$' + n;
  M.date = (iso) => {
    const d = new Date(iso + 'T00:00');
    const s = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return d.getFullYear() === 2026 ? s : s + ' ' + d.getFullYear();
  };

  // Last 12 months, ending with the current month.
  M.months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  M.revenue = [38400, 52100, 29800, 61500, 47200, 73900, 55600, 68300, 81200, 64700, 92500, 104300];
  M.wonCount = [1, 2, 1, 2, 1, 2, 1, 2, 2, 1, 3, 2];
  M.lostCount = [1, 0, 1, 1, 0, 1, 1, 0, 1, 2, 1, 1];

  const d = (name, org, contact, stage, value, close, late) => ({
    name, org, contact, stage, value, close, late: !!late,
    initials: contact.split(' ').map((p) => p[0]).join(''),
    prob: M.stage(stage).prob,
  });

  M.openDeals = [
    d('Data warehouse migration', 'Brightline Logistics', 'Priya Nair', 'New', 62000, '2027-02-26'),
    d('Support retainer 2027', 'Fernwood Education', 'Tom Okafor', 'New', 54500, '2027-01-30'),
    d('Customer portal pilot', 'Oakmere Retail', 'Grace Lindqvist', 'New', 41000, '2027-03-06'),
    d('Security audit package', 'Halden Health', 'Omar Haddad', 'New', 28500, '2027-02-12'),
    d('Analytics platform rollout', 'Northwind Labs', 'Dan Whitaker', 'Qualified', 88000, '2027-01-29'),
    d('Mobile app redesign', 'Juniper Media', 'Sofia Alvarez', 'Qualified', 52000, '2027-02-20'),
    d('Inventory API integration', 'Copperfield Manufacturing', 'Marcus Reid', 'Qualified', 46500, '2026-12-18', true),
    d('Cloud cost review', 'Atlas Financial', 'Hannah Becker', 'Qualified', 28000, '2027-01-15'),
    d('ERP connector build', 'Ridgeway Manufacturing', 'Leo Brandt', 'Proposal', 96000, '2027-01-22'),
    d('Data platform licence', 'Atlas Financial', 'Hannah Becker', 'Proposal', 72000, '2027-01-08'),
    d('Onboarding automation', 'Lumen Health', 'Aisha Karim', 'Proposal', 39500, '2026-12-12', true),
    d('Training programme', 'Fernwood Education', 'Tom Okafor', 'Proposal', 35500, '2027-01-16'),
    d('Warehouse tracking system', 'Brightline Logistics', 'Priya Nair', 'Negotiation', 81000, '2026-12-19', true),
    d('Platform renewal 2027', 'Northwind Labs', 'Dan Whitaker', 'Negotiation', 64000, '2026-12-31'),
    d('Managed support plan', 'Harbour & Finch', 'Ellen Marsh', 'Negotiation', 24000, '2027-01-05'),
  ];

  // Won and Lost columns hold every closed deal; these are the most recent.
  M.closed = {
    Won: {
      count: 20,
      value: M.revenue.reduce((a, b) => a + b, 0),
      cards: [
        d('Reporting suite', 'Juniper Media', 'Sofia Alvarez', 'Won', 58300, '2026-12-15'),
        d('Security monitoring', 'Halden Health', 'Omar Haddad', 'Won', 46000, '2026-12-04'),
        d('Payments integration', 'Atlas Financial', 'Hannah Becker', 'Won', 41000, '2026-11-26'),
        d('Fleet dashboard', 'Brightline Logistics', 'Priya Nair', 'Won', 29500, '2026-11-18'),
        d('Staff training', 'Oakmere Retail', 'Grace Lindqvist', 'Won', 22000, '2026-11-06'),
      ],
    },
    Lost: {
      count: 10,
      value: 296500,
      cards: [
        d('CRM migration', 'Kestrel Software', 'Ravi Menon', 'Lost', 34000, '2026-12-09'),
        d('Kiosk software', 'Oakmere Retail', 'Grace Lindqvist', 'Lost', 18500, '2026-11-20'),
        d('Website relaunch', 'Juniper Media', 'Sofia Alvarez', 'Lost', 27000, '2026-10-14'),
      ],
    },
  };

  M.byStage = M.openStages.map((s) => {
    const deals = M.openDeals.filter((x) => x.stage === s.key);
    const value = deals.reduce((a, x) => a + x.value, 0);
    return { ...s, deals, count: deals.length, value, expected: deals.reduce((a, x) => a + (x.value * x.prob) / 100, 0) };
  });
  M.openValue = M.byStage.reduce((a, s) => a + s.value, 0);
  M.expected = M.byStage.reduce((a, s) => a + s.expected, 0);
  M.winRate = Math.round((20 / 30) * 100);

  // Funnel: deals at or past each stage, last 12 months, Lost excluded.
  M.funnel = (() => {
    const rows = [{ ...M.stage('Won'), value: M.closed.Won.value, count: M.closed.Won.count }];
    for (let i = 3; i >= 0; i--) {
      const s = M.byStage[i];
      rows.unshift({ ...s, value: rows[0].value + s.value, count: rows[0].count + s.count });
    }
    return rows.map((r) => ({ ...r, pct: Math.round((r.value / rows[0].value) * 100) }));
  })();

  M.kpis = [
    { label: 'Revenue won this month', value: M.money(M.revenue[11]), sub: M.money(M.revenue[11] - M.revenue[10]) + ' more than November', up: true },
    { label: 'Open pipeline', value: M.money(M.openValue), sub: M.openDeals.length + ' open deals, 3 late' },
    { label: 'Expected revenue', value: M.money(M.expected), sub: 'Value × probability of close' },
    { label: 'Win rate', value: M.winRate + '%', sub: '20 won of 30 closed, last 12 months' },
  ];

  M.followUps = [
    { group: 'Overdue', items: [
      { text: 'Send revised proposal', for: 'Onboarding automation', date: '2026-12-19' },
      { text: 'Call about budget sign-off', for: 'Marcus Reid', date: '2026-12-20' },
      { text: 'Chase the signed order form', for: 'Warehouse tracking system', date: '2026-12-22' },
    ] },
    { group: 'Today', items: [
      { text: 'Demo of the reporting dashboards', for: 'Analytics platform rollout', date: '2026-12-23' },
      { text: 'Intro call about the support plan', for: 'Sofia Alvarez', date: '2026-12-23' },
    ] },
    { group: 'Next 7 days', items: [
      { text: 'Contract review with their legal team', for: 'Platform renewal 2027', date: '2026-12-28' },
      { text: 'Email pricing for a 3-year term', for: 'Data platform licence', date: '2026-12-29' },
      { text: 'Check in after the trial', for: 'Priya Nair', date: '2026-12-30' },
    ] },
  ];

  M.activity = [
    { type: 'call', text: 'Talked through the rollout timeline with Dan', for: 'Analytics platform rollout', when: '2 hours ago' },
    { type: 'stage', text: 'Moved from Qualified to Proposal', for: 'Training programme', when: '4 hours ago' },
    { type: 'email', text: 'Sent pricing for a 3-year term', for: 'Data platform licence', when: 'Yesterday' },
    { type: 'note', text: 'Budget approved by their CFO, waiting on legal', for: 'Platform renewal 2027', when: 'Yesterday' },
    { type: 'stage', text: 'Moved from Negotiation to Won', for: 'Reporting suite', when: '15 Dec' },
    { type: 'call', text: 'Intro call, interested in a support plan', for: 'Sofia Alvarez', when: '14 Dec' },
    { type: 'email', text: 'Shared the Lumen case study', for: 'Onboarding automation', when: '12 Dec' },
    { type: 'stage', text: 'Moved from New to Qualified', for: 'Inventory API integration', when: '11 Dec' },
    { type: 'stage', text: 'Moved from Proposal to Lost', for: 'CRM migration', when: '9 Dec' },
    { type: 'note', text: 'Asked for references in logistics', for: 'Warehouse tracking system', when: '8 Dec' },
  ];

  // Lucide icon paths (lucide.dev), drawn with currentColor.
  const P = {
    dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    pipeline: '<path d="M6 5v11"/><path d="M12 5v6"/><path d="M18 5v14"/>',
    deals: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
    contacts: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    orgs: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    email: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    note: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    stage: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    up: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  };
  M.icon = (name, size = 18) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`;

  M.nav = [
    { key: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { key: 'pipeline', label: 'Pipeline', icon: 'pipeline' },
    { key: 'deals', label: 'Deals', icon: 'deals' },
    { key: 'contacts', label: 'Contacts', icon: 'contacts' },
    { key: 'orgs', label: 'Organizations', icon: 'orgs' },
  ];

  M.typeColour = {
    call: { tint: '#D2F8EE', text: '#037C5C', label: 'Call' },
    email: { tint: '#D4EAF1', text: '#0E7699', label: 'Email' },
    note: { tint: '#FFF4DE', text: '#896825', label: 'Note' },
    stage: { tint: '#D2DCDF', text: '#073B4C', label: 'Stage change' },
  };

  // ---------- renderers (class names styled by each mockup) ----------

  M.chip = (k) => {
    const s = M.stage(k);
    return `<span class="chip" style="background:${s.tint}"><i style="background:${s.fill}"></i>${k}</span>`;
  };

  M.card = (x) => `
    <article class="card${x.late ? ' is-late' : ''}" tabindex="0" aria-label="${x.name}">
      <div class="card-top"><h4>${x.name}</h4><button class="icon-btn" aria-label="Actions for ${x.name}">${M.icon('more', 16)}</button></div>
      <div class="card-org">${x.org}</div>
      <div class="card-figs"><span class="mono card-val">${M.money(x.value)}</span><span class="mono card-prob">${x.prob}%</span></div>
      <div class="card-foot">
        <span class="card-date mono">${M.icon('calendar', 13)}${M.date(x.close)}</span>
        ${x.late ? '<span class="tag-late">Late</span>' : ''}
        <span class="avatar" title="${x.contact}">${x.initials}</span>
      </div>
    </article>`;

  M.followUpList = () =>
    M.followUps.map((g) => `
      <div class="fu-group">
        <div class="fu-head"><span>${g.group}</span><span class="fu-count${g.group === 'Overdue' ? ' is-overdue' : ''}">${g.items.length}</span></div>
        <ul>${g.items.map((f) => `
          <li class="fu">
            <span class="fu-check" role="checkbox" aria-checked="false" aria-label="Mark done"></span>
            <div class="fu-body"><div class="fu-text">${f.text}</div><a class="fu-for" href="#">${f.for}</a></div>
            <span class="fu-date mono${g.group === 'Overdue' ? ' is-overdue' : ''}">${g.group === 'Today' ? 'Today' : M.date(f.date)}</span>
          </li>`).join('')}
        </ul>
      </div>`).join('');

  M.activityList = (n = 10) =>
    `<ul class="act-list">${M.activity.slice(0, n).map((a) => {
      const c = M.typeColour[a.type];
      return `<li class="act">
        <span class="act-icon" style="background:${c.tint};color:${c.text}" title="${c.label}">${M.icon(a.type, 15)}</span>
        <div class="act-body"><div class="act-text">${a.text}</div><div class="act-meta"><a href="#">${a.for}</a><span>${a.when}</span></div></div>
      </li>`;
    }).join('')}</ul>`;

  // Line chart of revenue won. Returns an SVG string sized by its viewBox.
  M.lineChart = (o = {}) => {
    const w = o.w || 720, h = o.h || 240, pl = 52, pr = 24, pt = 28, pb = 30;
    const max = 120000, ticks = [0, 30000, 60000, 90000, 120000];
    const line = o.line || '#037C5C', area = o.area || '#06D6A0', grid = o.grid || '#E2E9EB', text = o.text || '#4E6A74';
    const v = M.revenue, n = v.length;
    const X = (i) => pl + (i * (w - pl - pr)) / (n - 1);
    const Y = (val) => pt + (1 - val / max) * (h - pt - pb);
    const pts = v.map((val, i) => [X(i), Y(val)]);
    let dPath = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      dPath += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
    }
    const id = 'g' + Math.random().toString(36).slice(2, 7);
    const last = pts[n - 1];
    const label = 'Revenue won by month, January to December 2026: ' + v.map((x, i) => M.months[i] + ' ' + M.money(x)).join(', ');
    return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="${label}">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${area}" stop-opacity="${o.areaTop ?? 0.35}"/><stop offset="1" stop-color="${area}" stop-opacity="0.02"/></linearGradient></defs>
      ${ticks.map((t) => `<line x1="${pl}" x2="${w - pr}" y1="${Y(t)}" y2="${Y(t)}" stroke="${grid}" stroke-width="1"/>
        <text x="${pl - 10}" y="${Y(t) + 4}" text-anchor="end" fill="${text}" font-size="11" class="mono">${M.short(t)}</text>`).join('')}
      ${M.months.map((m, i) => `<text x="${X(i)}" y="${h - 8}" text-anchor="middle" fill="${text}" font-size="11">${m}</text>`).join('')}
      <path d="${dPath} L${last[0]},${Y(0)} L${pts[0][0]},${Y(0)} Z" fill="url(#${id})"/>
      <path d="${dPath}" fill="none" stroke="${line}" stroke-width="2.5" stroke-linecap="round"/>
      ${pts.slice(0, -1).map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${o.dot || '#fff'}" stroke="${line}" stroke-width="2"/>`).join('')}
      <circle cx="${last[0]}" cy="${last[1]}" r="5.5" fill="${line}" stroke="${o.dot || '#fff'}" stroke-width="2.5"/>
      <g transform="translate(${last[0] - 38},${last[1] - 30})"><rect width="64" height="20" rx="6" fill="${o.tagBg || '#073B4C'}"/><text x="32" y="14" text-anchor="middle" fill="${o.tagText || '#fff'}" font-size="11" font-weight="600" class="mono">${M.short(v[n - 1])}</text></g>
    </svg>`;
  };

  // Grouped bars: deals won and lost per month.
  M.barChart = (o = {}) => {
    const w = o.w || 560, h = o.h || 220, pl = 32, pr = 12, pt = 16, pb = 30, max = 4;
    const grid = o.grid || '#E2E9EB', text = o.text || '#4E6A74';
    const won = o.won || '#06D6A0', lost = o.lost || '#B7C5CA';
    const n = M.months.length, slot = (w - pl - pr) / n, bw = Math.min(12, slot * 0.3);
    const Y = (val) => pt + (1 - val / max) * (h - pt - pb);
    const label = 'Deals won and lost by month, 2026: ' + M.months.map((m, i) => `${m} ${M.wonCount[i]} won, ${M.lostCount[i]} lost`).join('; ');
    const bar = (x, val, fill) => val ? `<rect x="${x}" y="${Y(val)}" width="${bw}" height="${Y(0) - Y(val)}" rx="3" fill="${fill}"/>` : '';
    return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="${label}">
      ${[0, 1, 2, 3, 4].map((t) => `<line x1="${pl}" x2="${w - pr}" y1="${Y(t)}" y2="${Y(t)}" stroke="${grid}"/><text x="${pl - 10}" y="${Y(t) + 4}" text-anchor="end" fill="${text}" font-size="11" class="mono">${t}</text>`).join('')}
      ${M.months.map((m, i) => {
        const cx = pl + slot * i + slot / 2;
        return bar(cx - bw - 1.5, M.wonCount[i], won) + bar(cx + 1.5, M.lostCount[i], lost) +
          `<text x="${cx}" y="${h - 8}" text-anchor="middle" fill="${text}" font-size="11">${m}</text>`;
      }).join('')}
    </svg>`;
  };
})();
