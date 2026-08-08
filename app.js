/* WizOrder Admin — v1 prototype.
   Hash routing so it works from file:// and any static server, with real
   back/forward and deep links. No build step, no dependencies. */


/* ══ tiny render helper ═════════════════════════════════════════ */
const h = (html) => html;
const esc = (s) => String(s).replace(/[&<>"']/g, c =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const cx = (...c) => c.filter(Boolean).join(" ");

/* Features not built yet are inert and announce themselves in the console.
   Emitted as a data attribute only — never a second `class`, because a duplicate
   class attribute is silently dropped by the browser and the control would look live.
   `data-unbuilt` rather than "deferred": the DOM is tenant-visible and should not
   carry our roadmap vocabulary. Styling hangs off the attribute selector. */
function deferred(feature) { console.log("deferred: " + feature); }
window.__deferred = deferred;
const inert = (feature) => `data-unbuilt="${esc(feature)}"`;

/* ══ ROLE ═══════════════════════════════════════════════════════
   One current-role value for the whole app. Every screen reads this rather than
   assuming full privileges. Carried in the URL so a reviewer can share
   "here is what a Requester sees". */
function currentRole(route) {
  const r = (route && route.query.get("role")) || DEFAULT_ROLE;
  return ROLES.some(x => x.key === r) ? r : DEFAULT_ROLE;
}

/* A control the current role may not use. Rendered DISABLED, never hidden: a tenant
   admin needs to know the capability exists and who to ask for it. */
function gated(role, capability, feature) {
  if (can(role, capability)) return { attrs: inert(feature), blocked: false };
  const need = CAPABILITIES[capability].requires;
  /* Attribute-only, never a second `class` — a duplicate class attribute is dropped
     by the browser and the control would look enabled. */
  return {
    blocked: true,
    attrs: `aria-disabled="true" tabindex="0" ` +
           `data-gated="${esc(need)}" title="Requires the ${esc(need)} role"`,
  };
}

/* Ownership badge — three states, applied wherever an attribute or entity is named.
     WizOrder standard → padlock, definition managed by WizCommerce
     Your team         → tenant-created, editable
     App: <name>       → external owner, info-token integration-managed treatment */
function ownerBadge(o, opts = {}) {
  const own = o && o.kind ? o : ownershipOf(o);
  const cls = own.kind === "app" ? "badge badge-info" : "badge";
  const lock = own.lock ? `<span aria-hidden="true">🔒</span>` : "";
  const glyph = own.kind === "app" ? `<span aria-hidden="true">↗</span>` : "";
  const mono = own.kind === "app" ? " mono" : "";
  return `<span class="${cls}${mono}${opts.small ? " badge-sm" : ""}" title="${esc(own.reason || own.label)}">${glyph}${lock}${esc(own.label)}</span>`;
}

/* ══ routing ════════════════════════════════════════════════════ */
const ROUTES = [
  { re: /^\/attributes\/new$/,                 name: "attributes.new"  },
  { re: /^\/attributes\/([^/]+)$/,             name: "attributes.show", keys:["name"] },
  { re: /^\/attributes$/,                      name: "attributes"      },
  { re: /^\/entities\/([^/]+)\/grid$/,         name: "entities.grid",   keys:["key"] },
  { re: /^\/entities\/([^/]+)$/,               name: "entities.show",   keys:["key"] },
  { re: /^\/entities$/,                        name: "entities"        },
];

function parse() {
  const raw = location.hash.replace(/^#/, "") || "/attributes";
  const [path, query] = raw.split("?");
  const params = new URLSearchParams(query || "");
  for (const r of ROUTES) {
    const m = r.re.exec(path);
    if (m) {
      const p = {};
      (r.keys || []).forEach((k, i) => p[k] = decodeURIComponent(m[i + 1]));
      return { name: r.name, params: p, query: params, path };
    }
  }
  return { name: "notfound", params: {}, query: params, path };
}

function go(path) { location.hash = path; }
window.__go = go;

/* ══ ASSISTIVE ANNOUNCEMENTS ════════════════════════════════════
   A polite live region. Used for things a sighted user sees but a screen-reader
   user would otherwise miss: selection counts, row insertion, filter results. */
function announce(msg) {
  let el = document.getElementById("live");
  if (!el) {
    el = document.createElement("div");
    el.id = "live";
    el.className = "sr-only";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.setAttribute("aria-atomic", "true");
    document.body.appendChild(el);
  }
  /* Clearing first makes repeat messages re-announce. */
  el.textContent = "";
  setTimeout(() => { el.textContent = msg; }, 30);
}

/* ══ FOCUS TRAP ═════════════════════════════════════════════════
   Sheets, drawers and confirmations trap focus while open and restore it on close.
   Without this a keyboard user tabs into the page behind an open dialog. */
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),' +
                  'textarea,select,[tabindex]:not([tabindex="-1"])';
let lastFocused = null;

function trapFocus(container) {
  if (!container) return;
  const items = () => [...container.querySelectorAll(FOCUSABLE)]
    .filter(el => el.offsetParent !== null || el === document.activeElement);
  const first = items()[0];
  if (first) first.focus();

  container.__trap = (e) => {
    if (e.key !== "Tab") return;
    const list = items();
    if (!list.length) return;
    const i = list.indexOf(document.activeElement);
    if (e.shiftKey && (i <= 0)) { e.preventDefault(); list[list.length - 1].focus(); }
    else if (!e.shiftKey && i === list.length - 1) { e.preventDefault(); list[0].focus(); }
  };
  container.addEventListener("keydown", container.__trap);
}

function releaseFocus() {
  if (lastFocused && document.contains(lastFocused)) {
    lastFocused.focus();
  }
  lastFocused = null;
}

/* ══ shell ══════════════════════════════════════════════════════ */
/* Deferred features are absent, not disabled — invisible, not teasing. */
const NAV = [
  { label:"Attributes",    path:"/attributes", match:/^attributes/ },
  { label:"Entities",      path:"/entities",   match:/^entities/   },
  { label:"Imports",       path:"/imports",    deferred:"imports"       },
  { label:"Users & Roles", path:"/users",      deferred:"users & roles" },
  { label:"Audit Log",     path:"/audit",      deferred:"audit log"     },
];

/* Which environment this build points at. Read-only in v1 — there is no sandbox
   promotion, so the rail states the environment rather than switching it.
   Change this constant (or ?env=sandbox) to see the sandbox treatment. */
const ENVIRONMENT = "production";

/* Environment pill — a LABEL, not a control.
   BOTH treatments are kept deliberately. Implementation staff point this portal at
   customer sandboxes, and must never be in doubt about which environment they are in:
     production — quiet, on --bg-muted, no stripes
     sandbox    — --bg-bold with amber hazard stripes and a top hazard line
   Per DECISION 3 in preamble.md, sandbox chrome is dark + amber, never orange. */
function envPill(env) {
  if (env === "sandbox") {
    return `
      <div class="env-pill is-sandbox" role="status" aria-label="Environment: sandbox">
        <span class="env-hazard" aria-hidden="true"></span>
        <span class="env-stripes" aria-hidden="true"></span>
        <span class="env-label">SANDBOX</span>
      </div>`;
  }
  return `
    <div class="env-pill" role="status" aria-label="Environment: production">
      <span class="env-dot"></span>Production
    </div>`;
}

function rail(route) {
  const items = NAV.map(n => {
    const active = n.match && n.match.test(route.name);
    if (n.deferred) {
      return `<div class="nav-item" data-unbuilt="${esc(n.deferred)}">${esc(n.label)}</div>`;
    }
    return `<a class="${cx("nav-item", active && "is-active")}" href="#${n.path}">${esc(n.label)}</a>`;
  }).join("");

  return `
    <nav class="rail" aria-label="Primary">
      <div class="rail-brand">
        <div class="rail-word">WizOrder</div>
        <div class="rail-sub mono">Admin</div>
      </div>
      <div class="rail-nav">${items}</div>
      <div class="rail-foot">${envPill(route.query.get("env") === "sandbox" ? "sandbox" : ENVIRONMENT)}</div>
    </nav>`;
}

/* ┌──────────────────────────────────────────────────────────────────────────┐
   │  PROTOTYPE-ONLY CONTROL — REMOVE BEFORE TENANT RELEASE                    │
   │                                                                          │
   │  The "Viewing as" switcher exists so reviewers can see what each role     │
   │  sees without six logins. In production the role comes from the session,  │
   │  and no user may change their own role from the UI.                       │
   │                                                                          │
   │  Removing it: delete roleSwitcher() and its call in topbar(). Role then   │
   │  resolves from DEFAULT_ROLE / the session. See docs/TENANT_READINESS.md.  │
   └──────────────────────────────────────────────────────────────────────────┘ */
function roleSwitcher(route) {
  const cur = currentRole(route);
  const open = route.query.get("roleopen") === "1";
  const link = (over) => {
    const q = new URLSearchParams(route.query);
    Object.entries(over).forEach(([k, v]) => v ? q.set(k, v) : q.delete(k));
    return "#" + route.path + (q.toString() ? "?" + q.toString() : "");
  };
  return `
    <div class="roleswitch" data-proto="role-switcher">
      <a class="roleswitch-btn" href="${link({ roleopen: open ? "" : "1" })}">
        <span class="roleswitch-label">Viewing as</span>
        <span class="roleswitch-value">${esc(roleOf(cur).label)}</span>
        <span aria-hidden="true" style="font-size:9px">▾</span>
      </a>
      ${open ? `
        <div class="menu roleswitch-menu" role="listbox" aria-label="Viewing as">
          <div class="menu-group">PROTOTYPE ONLY — REMOVE BEFORE TENANT RELEASE</div>
          ${ROLES.map(r => `
            <a class="menu-item${r.key === cur ? " is-on" : ""}" href="${link({ role: r.key, roleopen: "" })}">
              <span style="display:block">${esc(r.label)}${r.key === cur ? " ✓" : ""}</span>
              <span style="display:block;font-size:12px;color:var(--text-tertiary)">${esc(r.blurb)}</span>
            </a>`).join("")}
        </div>` : ""}
    </div>`;
}

function topbar(crumbs, route) {
  const parts = crumbs.map((c, i) => {
    const last = i === crumbs.length - 1;
    /* Only the final crumb is plain text; earlier crumbs need a path to link to. */
    const body = last || !c.path
      ? `<span class="${last ? "last" : ""}">${esc(c.label)}</span>`
      : `<a href="#${c.path}">${esc(c.label)}</a>`;
    return body + (last ? "" : `<span class="sep">/</span>`);
  }).join("");

  return `
    <header class="topbar">
      <div class="crumb">${parts}</div>
      <div class="topbar-search">
        <input class="input input-search" placeholder="Search attributes, entities, forms"
               aria-label="Search" ${inert("global search")}>
      </div>
      <!-- Removed for v1: "Pending changes" (change sets deferred) and the
           "Health 78" chip (health score deferred). The shell advertises only
           what v1 ships. -->
      <div class="topbar-right">
        ${roleSwitcher(route)}
        <span class="avatar">RI</span>
      </div>
    </header>`;
}

/* ══ shared components ══════════════════════════════════════════ */
const verdict = (v) => `
  <div class="verdict is-${esc(v.state)}">
    <span class="verdict-dot"></span>
    <div class="verdict-body">
      <div class="verdict-head">${esc(v.head)}</div>
      <div class="verdict-text">${v.text}</div>
    </div>
    ${v.action ? `<button class="btn btn-primary" ${inert("impact check")}>${esc(v.action)}</button>` : ""}
  </div>`;

const statCard = (s, activeFilter) => {
  const on = s.filter && s.filter === activeFilter;
  return `
    <div class="${cx("stat", s.filter && "is-latchable", on && "is-latched")}"
         ${s.filter ? `data-filter="${esc(s.filter)}"` : ""}
         ${s.filter ? 'role="button" tabindex="0"' : ""}>
      ${on ? `<button class="stat-clear" data-filter-clear aria-label="Clear the ${esc(s.label)} filter"><span aria-hidden="true">✕</span></button>` : ""}
      <div class="${cx("stat-num", "num", s.tone)}">${esc(s.num)}</div>
      <div class="stat-label">${esc(s.label)}</div>
    </div>`;
};

/* Entity tab bar — one renderer for every entity screen, so the overview and the grid
   can never disagree about which tabs exist. The deferred list is emitted as a comment
   in the markup: these were designed and approved, just not built for v1. */
function entityTabs(entity, activeKey) {
  const hasGrid = ENTITIES_WITH_GRID.includes(entity.key);
  const tabs = ENTITY_TABS
    .filter(t => !t.onlyWithGrid || hasGrid)
    .map(t => {
      const active = t.key === activeKey;
      if (active) return `<div class="tab is-active">${esc(t.label)}</div>`;
      if (t.deferred) return `<div class="tab" data-unbuilt="${esc(t.deferred)}">${esc(t.label)}</div>`;
      const href = t.key === "overview"   ? `#/entities/${entity.key}`
                 : t.key === "attributes" ? `#/attributes?entity=${entity.key}`
                 : `#/entities/${entity.key}/${t.key}`;
      const count = t.key === "attributes" ? ` (${entity.count})` : "";
      return `<a class="tab" href="${href}">${esc(t.label)}${count}</a>`;
    }).join("");

  return `
    <!-- Deferred entity tabs — designed and approved, not built in v1:
         ${ENTITY_DEFERRED_TABS.join(" · ")} -->
    <div class="tabs">${tabs}</div>`;
}

/* Confirmation for destructive / high-risk actions.
   Change sets are deferred, so these actions no longer batch into a review queue —
   they confirm inline, showing the impact check result up front. The verdict panel
   is reused verbatim; a "blocked" verdict disables the confirm button. */
function confirmSheet({ title, back, verdict: v, confirmLabel, feature }) {
  const blocked = v.state === "blocked";
  return `
    <div class="scrim" data-close-confirm></div>
    <aside class="confirm" role="alertdialog" aria-label="${esc(title)}">
      <div class="sheet-head">
        <div class="sheet-title">${esc(title)}</div>
        <a class="sheet-close" href="${back}" aria-label="Close">✕</a>
      </div>
      <div class="sheet-body" style="gap:var(--space-4)">
        ${verdict(v)}
        ${v.detail ? `<div class="stack">
          <div class="section-label">WHAT THIS AFFECTS</div>
          ${v.detail.map(d => `
            <div class="row-between" style="font-size:14px;padding:var(--space-2) 0;border-top:1px solid var(--bg-muted)">
              <span>${esc(d.label)}</span>
              <span class="badge badge-count num">${esc(String(d.count))}</span>
            </div>`).join("")}
        </div>` : ""}
      </div>
      <div class="sheet-foot">
        <a class="btn-text" style="color:var(--text-primary)" href="${back}">Cancel</a>
        ${blocked
          ? `<span class="row" style="gap:var(--space-3)">
               <span class="cfg-note">Clear the blocking issue to continue.</span>
               <button class="btn" disabled style="background:var(--border-default);color:var(--text-tertiary);border-color:var(--border-default);cursor:not-allowed">${esc(confirmLabel)}</button>
             </span>`
          : `<button class="btn btn-primary" ${inert(feature)}>${esc(confirmLabel)}</button>`}
      </div>
    </aside>`;
}

const pageHead = (title, sub, actions = "") => `
  <div class="page-head">
    <div class="page-head-l">
      <div class="page-title">${title}</div>
      ${sub ? `<div class="page-sub">${sub}</div>` : ""}
    </div>
    ${actions ? `<div class="page-head-r">${actions}</div>` : ""}
  </div>`;

/* ══ screen: /attributes ════════════════════════════════════════ */
const AL_COLS = "40px minmax(220px,1fr) 200px 140px 160px 90px 120px 150px 150px 110px 40px";

/* Seed rows carry their configuration in the label: "Money (USD, half-even, 2dp)".
   The filter and the chip care about the type itself. Longest-prefix match against the
   catalogue, so "Option list (single, 9 options)" resolves to "Option list (single)"
   rather than the non-existent "Option list". */
function baseType(t) {
  const hit = TYPE_NAMES
    .filter(n => t === n || t.startsWith(n + " ") || t.startsWith(n + ","))
    .sort((a, b) => b.length - a.length)[0];
  if (hit) return hit;
  const i = t.indexOf(" (");
  return i === -1 ? t : t.slice(0, i);
}

function attributeList(route) {
  const role = currentRole(route);
  const ent = route.query.get("entity") || "order";
  const filter = route.query.get("filter") || "";
  const typeFilter = route.query.get("type") || "";
  const typeOpen = route.query.get("typeopen") === "1";

  let rows = ATTRIBUTES.filter(a => a.entity === ent);
  if (filter === "lowfill")    rows = rows.filter(a => a.fill < 5);
  if (filter === "noowner")    rows = rows.filter(a => !a.owner);
  if (filter === "deprecated") rows = rows.filter(a => a.state === "Deprecated" || a.state === "Archived");
  /* Type filter matches the base type, ignoring the parenthesised configuration. */
  if (typeFilter) rows = rows.filter(a => baseType(a.type) === typeFilter);

  const confirmAction = route.query.get("confirm") || "";

  const qs = (over) => {
    const q = new URLSearchParams();
    const v = { entity: ent, filter, type: typeFilter, confirm: confirmAction, ...over };
    if (v.entity) q.set("entity", v.entity);
    if (v.filter) q.set("filter", v.filter);
    if (v.type)   q.set("type", v.type);
    if (v.typeopen) q.set("typeopen", "1");
    if (v.confirm) q.set("confirm", v.confirm);
    return "#/attributes?" + q.toString();
  };

  const strip = ENTITIES.map(e => `
    <a class="${cx("echip", e.key === ent && "is-on")}" href="#/attributes?entity=${e.key}">
      <span>${esc(e.name)}</span>
      <span class="${cx("echip-count","num", e.count > 200 ? "crit" : e.count >= 80 ? "warn" : "")}">${e.count}</span>
    </a>`).join("");

  const head = `
    <div class="thead" style="display:grid;grid-template-columns:${AL_COLS}">
      <div><span class="check" aria-hidden="true"></span></div>
      <div class="th">NAME</div><div class="th">TYPE</div><div class="th">GROUP</div>
      <div class="th">WRITTEN BY</div><div class="th r">USED IN</div><div class="th">FILL RATE</div>
      <div class="th">ACCESS</div><div class="th">OWNER</div><div class="th">STATE</div><div></div>
    </div>`;

  const body = rows.length ? rows.map(a => `
    <div class="${cx("trow", a.checked && "is-selected")}"
         style="display:grid;grid-template-columns:${AL_COLS}"
         data-attr="${esc(a.name)}" role="row" tabindex="0"
         aria-selected="${a.checked}" aria-label="${esc(a.label)}, ${esc(a.name)}">
      <div><span class="${cx("check", a.checked && "is-on")}" role="checkbox"
                aria-checked="${a.checked}" tabindex="0"
                data-select="${esc(a.name)}"
                aria-label="Select ${esc(a.label)}">${a.checked ? "✓" : ""}</span></div>
      <div class="cell-2l">
        <span class="cell-name">${esc(a.label)}</span>
        <span class="row" style="gap:var(--space-2);min-width:0">
          <span class="cell-sub mono">${esc(a.name)}</span>
          ${ownerBadge(a.ownership, { small: true })}
        </span>
      </div>
      <div><span class="badge ellip">${esc(a.type)}</span></div>
      <div class="ellip">${esc(a.group)}</div>
      <div class="row">${a.writtenBy.map(w =>
        w.kind === "i"
          ? `<span class="badge badge-info mono">↗ ${esc(w.text)}</span>`
          : `<span class="badge">${w.kind === "c" ? "ƒ " : ""}${esc(w.text)}</span>`).join("")}</div>
      <div class="cell-r num cell-link" data-used="${esc(a.name)}">${a.usedIn}</div>
      <div class="row">
        <span class="${cx("meter", a.fill < 5 && "is-empty")}">
          ${a.fill >= 5 ? `<span class="meter-fill" style="width:${a.fill}%"></span>` : ""}
        </span>
        <span class="num" style="font-size:12px;color:var(--text-tertiary)">${a.fill}%</span>
      </div>
      <div>${a.integrationManaged
        ? `<span class="badge badge-info mono">↗ NetSuite</span>`
        : `<span style="font-size:14px;color:var(--text-secondary)">${esc(a.access)}</span>`}</div>
      <div>${a.owner
        ? `<span class="row"><span class="avatar sm">${esc(a.initials)}</span><span class="ellip">${esc(a.owner)}</span></span>`
        : `<button class="btn-text" style="color:var(--warning-dark)" ${inert("assign owner")}>Assign owner</button>`}</div>
      <div class="row"><span class="dot dot-${a.state.toLowerCase()}"></span>${esc(a.state)}</div>
      <button class="rowmenu" ${inert("row menu")} aria-label="More actions for ${esc(a.label)}">
        <span aria-hidden="true">⋯</span></button>
    </div>`).join("")
  : `<div class="empty">
       <div class="empty-title">No attributes match these filters</div>
       <div class="empty-sub">${[filter, typeFilter].filter(Boolean).length || 1} filter${[filter, typeFilter].filter(Boolean).length === 1 ? " is" : "s are"} active.</div>
       <a class="btn-text" href="#/attributes?entity=${ent}">Clear filters</a>
     </div>`;

  const selected = rows.filter(r => r.checked).length;

  return {
    crumbs: [{ label:"Data Model", path:"/attributes" }, { label:"Attributes" }],
    html: `
      <div class="page">
        ${pageHead("Attributes", "Fields that store information on WizOrder records.", `
          <button class="btn" ${inert("export definitions")}>Export definitions</button>
          ${(() => { const g = gated(role, "create", "create attribute");
             return g.blocked
               ? `<span class="btn btn-primary" ${g.attrs}>Create attribute</span>`
               : `<a class="btn btn-primary" href="#/attributes/new">Create attribute</a>`; })()}`)}

        <div class="strip">${strip}</div>

        <div class="stat-grid">${SUMMARY.map(s => statCard(s, filter)).join("")}</div>

        <div class="stack">
          <div class="row-between">
            <div class="row" style="flex-wrap:wrap">
              ${FILTER_DIMS.map(f => f === "Type"
                ? `<button class="pill${typeOpen ? " is-latched" : ""}" data-typefilter aria-haspopup="listbox" aria-expanded="${typeOpen}">Type
                     <span aria-hidden="true" style="font-size:9px">▾</span></button>`
                : `<button class="pill" ${inert("filter: " + f.toLowerCase())} aria-disabled="true">${esc(f)} <span aria-hidden="true" style="font-size:9px">▾</span></button>`
              ).join("")}
            </div>
            <div class="row">
              <input class="input" style="width:280px" placeholder="Search label or internal name" ${inert("attribute search")}>
              <button class="btn btn-sm" ${inert("saved views")}>View: Cleanup candidates ▾</button>
            </div>
          </div>
          ${typeOpen ? `
            <div class="menu" role="listbox" aria-label="Filter by type">
              ${TYPE_FAMILIES.map(f => `
                <div class="menu-group">${esc(f.name)}</div>
                ${f.types.map(t => `
                  <a class="menu-item${typeFilter === t.name ? " is-on" : ""}"
                     href="${qs({ type: t.name === typeFilter ? "" : t.name })}">
                    ${esc(t.name)}${typeFilter === t.name ? " ✓" : ""}</a>`).join("")}
              `).join("")}
            </div>` : ""}

          ${(filter || typeFilter) ? `<div class="row">
            ${filter ? `<span class="pill is-latched">${esc(SUMMARY.find(s => s.filter === filter).label)}
              <a href="${qs({ filter: "" })}" style="color:var(--text-tertiary)" aria-label="Remove this filter"><span aria-hidden="true">✕</span></a></span>` : ""}
            ${typeFilter ? `<span class="pill is-latched">Type is ${esc(typeFilter)}
              <a href="${qs({ type: "" })}" style="color:var(--text-tertiary)" aria-label="Remove the type filter"><span aria-hidden="true">✕</span></a></span>` : ""}
            <a class="btn-text" style="font-size:12px" href="#/attributes?entity=${ent}">Clear all</a>
          </div>` : ""}
        </div>

        <div class="table">${head}${body}</div>
        <div style="height:${selected ? "72px" : "0"}"></div>
      </div>
      ${selected ? `
      <div class="bulkbar" role="region" aria-label="Bulk actions">
        <!-- The count is a live region: a screen-reader user hears the selection
             change without having to go looking for it. -->
        <span class="bulkbar-count" role="status" aria-live="polite" aria-atomic="true"
              >${selected} attribute${selected === 1 ? "" : "s"} selected</span>
        <span class="bulkbar-div"></span>
        <button ${inert("bulk: move to group")}>Move to group</button>
        <button ${inert("bulk: assign owner")}>Assign owner</button>
        <button ${inert("bulk: set access")}>Set access</button>
        <!-- "Add to change set" removed: change sets are deferred. Deprecate now routes
             through an inline impact confirmation instead of a change set. -->
        <span class="bulkbar-div"></span>
        ${(() => { const g = gated(role, "deprecate", "bulk: deprecate");
           return g.blocked
             ? `<span class="danger" ${g.attrs}>Deprecate</span>`
             : `<a class="danger" href="${qs({ confirm: "deprecate-bulk" })}">Deprecate</a>`; })()}
      </div>` : ""}
      ${confirmAction === "deprecate-bulk" ? confirmSheet({
        title: `Deprecate ${selected} attributes`,
        back: qs({ confirm: "" }),
        verdict: DEPRECATE_IMPACT.bulk,
        confirmLabel: `Deprecate ${selected} attributes`,
        feature: "bulk: deprecate",
      }) : ""}`,
  };
}

/* ══ screen: /attributes/:name ══════════════════════════════════ */
function attributeDetail(route) {
  const role = currentRole(route);
  const name = route.params.name;
  const attr = ATTRIBUTES.find(a => a.name === name);
  const showDeps = route.query.get("panel") === "dependencies";

  if (!attr) {
    return {
      crumbs: [{ label:"Attributes", path:"/attributes" }, { label:name }],
      html: `<div class="page">
        <div class="empty">
          <div class="empty-title">No attribute named ${esc(name)}</div>
          <div class="empty-sub">It may have been renamed, or archived and hidden from this list.</div>
          <a class="btn-text" href="#/attributes">Back to attributes</a>
        </div></div>`,
    };
  }

  /* Full detail content exists for payment_terms; others show their row data. */
  const d = attr.name === DETAIL.name ? DETAIL : {
    label: attr.label, name: attr.name, entity: "Order",
    type: attr.type, managed: "WizOrder standard", state: attr.state,
    definition: [
      { k:"Business definition", v:"—" },
      { k:"Owner", v: attr.owner || "Unassigned" },
      { k:"Type", v: attr.type, locked:true },
      { k:"Internal name", v: attr.name, locked:true, mono:true },
      { k:"Group", v: attr.group },
      { k:"Write sources", v: attr.writtenBy.map(w => w.text).join(", ") },
      { k:"Access", v: attr.access },
    ],
    stats: [
      { num:String(attr.usedIn), label:"Places used" },
      { num:attr.fill + "%", label:"Fill rate" },
      { num:attr.state, label:"State" },
      { num:attr.owner ? attr.initials : "—", label:"Owner" },
    ],
  };

  return {
    crumbs: [
      { label:"Attributes", path:"/attributes" },
      { label:"Order", path:"/attributes?entity=order" },
      { label:d.label },
    ],
    html: `
      <div class="page">
        <!-- "Add to change set" removed: change sets are deferred. Deprecate routes
             through an inline impact confirmation instead. -->
        ${pageHead(esc(d.label), "", `
          ${(() => { const g = gated(role, "edit", "edit attribute");
             return `<button class="btn" ${g.attrs}>Edit</button>`; })()}
          ${(() => { const g = gated(role, "deprecate", "deprecate attribute");
             return g.blocked
               ? `<span class="btn" style="color:var(--error-dark)" ${g.attrs}>Deprecate</span>`
               : `<a class="btn" style="color:var(--error-dark)" href="#/attributes/${esc(d.name)}?confirm=deprecate">Deprecate</a>`; })()}
          <button class="btn btn-icon" ${inert("attribute menu")} aria-label="More actions for ${esc(d.label)}"><span aria-hidden="true">⋯</span></button>`)}
        <div class="mono" style="font-size:12px;color:var(--text-tertiary);margin-top:calc(-1 * var(--space-4))">${esc(d.name)}</div>
        <div class="meta-row">
          <span class="badge">${esc(d.entity)}</span>
          <span class="badge">${esc(d.type)}</span>
          ${ownerBadge(attr.ownership)}
          <span class="badge"><span class="dot dot-${d.state.toLowerCase()}"></span>${esc(d.state)}</span>
        </div>

        <div class="tabs">
          <div class="tab is-active">Definition</div>
          <div class="tab" data-unbuilt="attribute values">Values</div>
          <div class="tab" data-unbuilt="data health">Data health</div>
          <a class="tab" href="#/attributes/${esc(d.name)}?panel=dependencies">Where it's used (${attr.usedIn})</a>
          <div class="tab" data-unbuilt="attribute history">History</div>
        </div>

        <div class="two-col">
          <div class="col">
            <div class="panel">
              <div class="panel-title">Definition</div>
              ${d.definition.map(r => `
                <div class="kv">
                  <div class="kv-k">${esc(r.k)}</div>
                  <!-- A locked field always states WHY it is locked. Never a bare
                       disabled input: the reader must know who owns the definition. -->
                  <div class="kv-v">
                    <span class="${r.mono ? "mono" : ""}">${esc(r.v)}${r.locked ? ` <span class="lock" aria-label="Locked">🔒</span>` : ""}</span>
                    ${r.locked
                      ? `<span class="kv-reason">${esc(r.reason || attr.ownership.reason)}</span>`
                      : (r.reason ? `<span class="kv-reason">${esc(r.reason)}</span>` : "")}
                  </div>
                </div>`).join("")}
            </div>
          </div>
          <div class="side">
            ${d.stats.map(s => `
              <div class="stat is-plain">
                <div class="stat-num num">${esc(s.num)}</div>
                <div class="stat-label">${esc(s.label)}</div>
              </div>`).join("")}
            <a class="btn" style="text-align:center" href="#/attributes/${esc(d.name)}?panel=dependencies">
              Where it's used (${attr.usedIn})</a>
          </div>
        </div>
      </div>
      ${showDeps ? dependencyDrawer(d) : ""}
      ${route.query.get("confirm") === "deprecate" ? confirmSheet({
        title: `Deprecate ${d.label}`,
        back: `#/attributes/${encodeURIComponent(d.name)}`,
        verdict: DEPRECATE_IMPACT[d.name] || DEPRECATE_IMPACT.clean,
        confirmLabel: "Deprecate attribute",
        feature: "deprecate attribute",
      }) : ""}`,
  };
}

/* Dependency LIST — v1 scope, not the full explorer. */
function dependencyDrawer(d) {
  const groups = DEPENDENCIES.groups.map(g => `
    <div class="dsec">
      <div class="dsec-head" data-dsec="${esc(g.name)}">
        <span class="dsec-title">
          <span class="dsec-caret" aria-hidden="true">${g.items.length ? "▾" : "›"}</span>
          ${esc(g.name)}
          ${g.integration ? `<span class="badge badge-info mono">↗ NetSuite</span>` : ""}
        </span>
        <span class="badge badge-count num">${g.count}</span>
      </div>
      ${g.items.map(it => `
        <div class="dref" ${g.deferred ? inert(g.deferred) : ""}
             style="${g.warn ? "border-left:3px solid var(--warning-main)" : ""}">
          <div style="flex:1;min-width:0">
            <div class="dref-name ellip">${esc(it.name)}</div>
            <div class="dref-meta">${esc(it.meta)}</div>
          </div>
        </div>`).join("")}
    </div>`).join("");

  return `
    <div class="scrim" data-close-panel></div>
    <aside class="drawer" role="dialog" aria-label="Where this attribute is used">
      <div class="drawer-head">
        <div>
          <div class="sheet-title">Where <span class="mono">${esc(d.name)}</span> is used</div>
          <div class="page-sub">${DEPENDENCIES.total} references across ${DEPENDENCIES.surfaces} surfaces</div>
        </div>
        <button class="sheet-close" data-close-panel aria-label="Close">✕</button>
      </div>
      <div class="sheet-body scr" style="gap:0">
        <div style="padding-bottom:var(--space-4)">${verdict(DEPENDENCIES.verdict)}</div>
        ${groups}
      </div>
      <div class="sheet-foot">
        <button class="btn-text" ${inert("export dependency report")}>Export dependency report (CSV)</button>
        <button class="btn btn-primary" ${inert("impact check")}>Run impact check</button>
      </div>
    </aside>`;
}

/* ══ screen: /attributes/new — wizard sheet over the list ═══════ */

/* One Configuration field. Collapse flags render here rather than as separate types.
   `flags` is the set of enabled flag labels, carried in the URL so the revealed
   sub-fields are reachable and deep-linkable rather than hidden behind an inert click. */
function configField(f, typeName, flags, path) {
  const id = f.label;
  const toggled = flags.has(id);

  if (f.kind === "check") {
    /* URL state wins over the seeded default, so the flag can actually be exercised. */
    const on = toggled ? !f.on : f.on;
    const revealed = f.reveals && f.reveals.on === true && on;
    const next = new Set(flags);
    toggled ? next.delete(id) : next.add(id);
    const href = path(next);
    return `
      <div class="cfg">
        <a class="row" style="font-size:14px;cursor:pointer" href="${href}">
          <span class="${cx("check", on && "is-on")}">${on ? "✓" : ""}</span>${esc(f.label)}
        </a>
        ${f.note ? `<div class="cfg-note">${esc(f.note)}</div>` : ""}
        ${revealed ? `<div class="cfg-reveal">${f.reveals.fields.map(x => configField(x, typeName, flags, path)).join("")}</div>` : ""}
      </div>`;
  }

  if (f.kind === "select") {
    /* A toggled select advances to its revealing option, so the reveal is reachable. */
    const sel = (f.reveals && toggled) ? f.reveals.on : f.sel;
    const revealed = f.reveals && f.reveals.on === sel;
    const next = new Set(flags);
    toggled ? next.delete(id) : next.add(id);
    const href = f.reveals ? path(next) : null;
    return `
      <div class="cfg">
        <div class="cfg-label">${esc(f.label)}</div>
        ${href ? `<a class="seg" href="${href}">` : `<div class="seg">`}
          ${f.options.map((o, i) => `<span class="${cx("seg-item", i === sel && "is-on")}">${esc(o)}</span>`).join("")}
        ${href ? `</a>` : `</div>`}
        ${f.note ? `<div class="cfg-note">${esc(f.note)}</div>` : ""}
        ${revealed ? `<div class="cfg-reveal">${f.reveals.fields.map(x => configField(x, typeName, flags, path)).join("")}</div>` : ""}
      </div>`;
  }

  if (f.kind === "text" || f.kind === "number") {
    return `
      <div class="cfg">
        <div class="cfg-label">${esc(f.label)}</div>
        <input class="${cx("input", f.mono && "mono")}" style="max-width:280px"
               value="${esc(f.value)}" readonly ${inert("config: " + f.label.toLowerCase())}>
      </div>`;
  }

  if (f.kind === "note") {
    return `<div class="cfg-note mono">${esc(f.text)}</div>`;
  }

  if (f.kind === "picker") {
    return `
      <div class="cfg">
        <div class="cfg-label">${esc(f.label)}</div>
        <div class="row" style="flex-wrap:wrap">
          ${f.chosen.map(v => `<span class="badge mono" style="background:var(--primary-bg);border-color:var(--primary-main)">${esc(v)} ✕</span>`).join("")}
          ${f.available.map(v => `<span class="badge mono" ${inert("freeze value: " + v)}>+ ${esc(v)}</span>`).join("")}
        </div>
        <div class="cfg-note">Frozen values keep their value at commit even if the source record changes later.</div>
      </div>`;
  }

  /* Option list editor — carries the guardrail. */
  if (f.kind === "options") {
    const n = 9;   /* the seeded payment_terms list */
    const g = OPTION_GUARDRAIL;
    return `
      <div class="cfg">
        <div class="cfg-label">${esc(f.label)}</div>
        <div class="row" style="flex-wrap:wrap">
          ${["Net 15","Net 30","Net 45","Net 60","Net 90","Prepaid","COD","Credit card","Wire"]
            .map(o => `<span class="badge">${esc(o)}</span>`).join("")}
          <button class="btn-text" ${inert("add option")}>+ Add option</button>
        </div>
        <div class="cfg-note num">${n} of ${g.warnAt} recommended · hard limit ${g.blockAt}</div>
        ${optionGuardrail(n)}
      </div>`;
  }
  return "";
}

/* Soft warning at 40, block at 100 with "Convert to an entity". */
function optionGuardrail(count) {
  const g = OPTION_GUARDRAIL;
  if (count >= g.blockAt) {
    return verdict({
      state: "blocked",
      head: "Too many options for a list",
      text: `${count} options is too many. Lists this size belong in an entity, so each option can have its own fields, owner, and lifecycle.`,
      action: "Convert to an entity",
    });
  }
  if (count >= g.warnAt) {
    return verdict({
      state: "review",
      head: "This list is getting long",
      text: `${count} options is past the ${g.warnAt} we recommend. Consider whether these are really records with their own fields and owner.`,
      action: "Convert to an entity",
    });
  }
  return "";
}

function wizardSheet(route) {
  const sel = route.query.get("type") || "Money";
  const step = route.query.get("step") === "config" ? 2 : 1;

  /* Config flags live in the URL, so a reviewer can link straight to
     "Date with Include time on, timezone = Absolute UTC". */
  const flags = new Set((route.query.get("flags") || "").split("|").filter(Boolean));
  const flagPath = (next) => {
    const q = new URLSearchParams();
    q.set("type", sel);
    if (step === 2) q.set("step", "config");
    const f = [...next].join("|");
    if (f) q.set("flags", f);
    return "#/attributes/new?" + q.toString();
  };

  const steps = WIZARD_STEPS.map((s, i) => `
    ${i ? `<span class="step-line"></span>` : ""}
    <span class="${cx("step", i === step && "is-current", i < step && "is-done")}">
      <span class="step-mark">${i < step ? "✓" : ""}</span>
      <span class="step-label">${esc(s)}</span>
    </span>`).join("");

  const families = TYPE_FAMILIES.map(f => `
    <div>
      <div class="section-label" style="margin-bottom:var(--space-2)">${esc(f.name)}</div>
      <div class="stack">
        ${f.types.map(t => {
          const on = t.name === sel;
          return `
          <a class="type-card${on ? " is-on" : ""}" href="#/attributes/new?type=${encodeURIComponent(t.name)}${step === 2 ? "&step=config" : ""}">
            <div class="ent-card-top">
              <span style="font-size:14px;font-weight:500">${esc(t.name)}</span>
              ${t.ex ? `<span class="${cx("type-ex", t.mono && "mono")}">${esc(t.ex)}</span>` : ""}
            </div>
            <div class="ent-value">${esc(t.use)}</div>
          </a>`;
        }).join("")}
      </div>
    </div>`).join("");

  const type = TYPE_NAMES.includes(sel)
    ? TYPE_FAMILIES.flatMap(f => f.types).find(t => t.name === sel)
    : TYPE_FAMILIES.flatMap(f => f.types).find(t => t.name === "Money");

  const matrix = matrixFor(type.name);
  const confused = CONFUSED_WITH[type.name];

  const right = step === 2 ? `
    <div>
      <div style="font-size:14px;font-weight:500;margin-bottom:var(--space-3)">Configure ${esc(type.name)}</div>
      <div class="stack">${(type.config || []).map(f => configField(f, type.name, flags, flagPath)).join("")}</div>
    </div>`
  : `
    <div>
      <div style="font-size:14px;font-weight:500;margin-bottom:var(--space-3)">How ${esc(type.name)} behaves</div>
      <div style="border:1px solid var(--border-hairline);border-radius:var(--radius-sm);overflow:hidden">
        ${matrix.map(m => `
          <div class="row-between" style="padding:var(--space-3);border-bottom:1px solid var(--border-hairline);background:var(--bg-surface)">
            <span style="font-size:14px">${esc(m.label)}</span>
            <span class="row">
              ${m.reason ? `<span style="font-size:12px;color:var(--text-tertiary);text-align:right">${esc(m.reason)}</span>` : ""}
              ${m.partial ? `<span class="badge badge-sm badge-warning"><span class="dot" style="background:var(--warning-main)"></span>Partial</span>`
                : m.no    ? `<span class="badge badge-sm">✕ No</span>`
                          : `<span class="badge badge-sm badge-success">✓ Yes</span>`}
            </span>
          </div>`).join("")}
      </div>
    </div>

    ${confused ? `
      <div class="panel" style="background:var(--bg-muted)">
        <div class="section-label">COMMONLY CONFUSED WITH</div>
        <div style="font-size:14px;line-height:1.5;margin-top:var(--space-2)">
          <b style="font-weight:500">${esc(confused.with)}</b> — ${esc(confused.text)}
        </div>
      </div>` : ""}

    ${(type.config || []).length ? `
      <div class="stack">
        <div class="section-label">NEXT: CONFIGURATION</div>
        <div class="row" style="flex-wrap:wrap">
          ${(type.config || []).map(f => `<span class="badge">${esc(f.label)}</span>`).join("")}
        </div>
      </div>` : ""}`;

  const continueTo = step === 1
    ? (() => { const q=new URLSearchParams(); q.set("type",type.name); q.set("step","config");
                const f=[...flags].join("|"); if(f) q.set("flags",f);
                return "#/attributes/new?"+q.toString(); })()
    : null;

  return `
    <div class="scrim" data-close-sheet></div>
    <aside class="sheet" role="dialog" aria-label="Create attribute">
      <div class="sheet-head">
        <div class="sheet-title">Create attribute</div>
        <button class="sheet-close" data-close-sheet aria-label="Close">✕</button>
      </div>
      <div class="steps">${steps}</div>
      <div class="sheet-body scr" style="flex-direction:row;gap:0;padding:0">
        <div class="scr" style="width:400px;flex:0 0 400px;border-right:1px solid var(--border-hairline);overflow-y:auto;padding:var(--space-4);display:flex;flex-direction:column;gap:var(--space-5)">
          ${families}
        </div>
        <div class="scr" style="flex:1;overflow-y:auto;padding:var(--space-5);display:flex;flex-direction:column;gap:var(--space-5);min-width:0">
          ${right}
        </div>
      </div>
      <div class="sheet-foot">
        ${step === 2
          ? `<a class="btn-text" style="color:var(--text-primary)" href="${(() => { const q=new URLSearchParams(); q.set("type",type.name); const f=[...flags].join("|"); if(f) q.set("flags",f); return "#/attributes/new?"+q.toString(); })()}">← Back</a>`
          : `<a class="btn-text" style="color:var(--text-primary)" href="#/attributes">Cancel</a>`}
        <div class="sheet-foot-r">
          <button class="btn" ${inert("save attribute draft")}>Save as draft</button>
          ${continueTo
            ? `<a class="btn btn-primary" href="${continueTo}">Continue</a>`
            : `<button class="btn btn-primary" ${inert("wizard step 4")}>Continue</button>`}
        </div>
      </div>
    </aside>`;
}

/* ══ screen: /entities ══════════════════════════════════════════ */
function entityList(route) {
  const role = currentRole(route);
  const cards = ENTITIES.map(e => `
    <a class="ent-card" href="#/entities/${e.key}">
      <div class="ent-card-top">
        <span class="ent-name">${esc(e.name)}</span>
        <span class="${cx("ent-count","num", e.count > 200 ? "crit" : e.count >= 80 ? "warn" : "")}"
              style="color:${e.count > 200 ? "var(--error-dark)" : e.count >= 80 ? "var(--warning-dark)" : "var(--text-tertiary)"}">${e.count}</span>
      </div>
      <span class="ent-value mono">${esc(e.value)}</span>
      <span class="row ent-badge" style="gap:var(--space-2);flex-wrap:wrap">
        <span class="badge badge-sm badge-${DOMAIN_TONE[e.domain]}">${esc(e.domain)}</span>
        ${ownerBadge(e.ownership, { small: true })}
      </span>
    </a>`).join("");

  return {
    crumbs: [{ label:"Data Model", path:"/entities" }, { label:"Entities" }],
    html: `
      <div class="page">
        ${pageHead("Entities", "Record types in the WizOrder standard model.", `
          ${(() => { const g = gated(role, "create", "custom entity creation");
             return `<button class="btn" ${g.attrs}>Add entity</button>`; })()}`)}
        <div class="ent-grid">${cards}</div>
      </div>`,
  };
}

/* ══ screen: /entities/:key ═════════════════════════════════════ */
function entityOverview(route) {
  const role = currentRole(route);
  const e = ENTITIES.find(x => x.key === route.params.key);
  if (!e) {
    return {
      crumbs: [{ label:"Entities", path:"/entities" }, { label:route.params.key }],
      html: `<div class="page"><div class="empty">
        <div class="empty-title">No record type named ${esc(route.params.key)}</div>
        <div class="empty-sub">Check the address, or pick a record type from the list.</div>
        <a class="btn-text" href="#/entities">Back to entities</a>
      </div></div>`,
    };
  }

  const rels = RELATIONSHIPS[e.key] || [];
  const hasGrid = e.key === "order-line";

  return {
    crumbs: [{ label:"Entities", path:"/entities" }, { label:e.name }],
    html: `
      <div class="page">
        ${pageHead(esc(e.name), esc(ENTITY_BLURB[e.key] || `Records of type ${e.name}.`), `
          ${(() => { const g = gated(role, "edit", "edit entity");
             return `<button class="btn" ${g.attrs}>Edit</button>`; })()}`)}
        <div class="mono" style="font-size:12px;color:var(--text-tertiary);margin-top:calc(-1 * var(--space-4))">${esc(e.value)}</div>
        <div class="meta-row">
          <span class="badge badge-sm badge-${DOMAIN_TONE[e.domain]}">${esc(e.domain)}</span>
          ${ownerBadge(e.ownership)}
        </div>

        ${entityTabs(e, "overview")}

        <div class="two-col">
          <div class="col">
            <div class="stat-grid" style="grid-template-columns:repeat(2,1fr)">
              <a class="stat is-latchable" href="#/attributes?entity=${e.key}">
                <div class="stat-num num" style="color:${e.count > 200 ? "var(--error-dark)" : "inherit"}">${e.count}</div>
                <div class="stat-label">Attributes</div>
              </a>
              <div class="stat">
                <div class="stat-num num">${rels.length}</div>
                <div class="stat-label">Relationships</div>
              </div>
            </div>

            ${rels.length ? `
              <div class="panel">
                <div class="section-label">RELATIONSHIPS</div>
                <div class="stack" style="margin-top:var(--space-3)">
                  ${rels.map(r => `
                    <div class="row-between">
                      <span style="font-size:14px">${esc(r.label)}</span>
                      <span class="badge badge-count mono">${esc(r.card)}</span>
                    </div>`).join("")}
                </div>
              </div>` : ""}
          </div>

          <div class="side">
            <!-- At a glance mirrors the v1 tab set. No Forms entry: the form builder is deferred. -->
            <div class="panel">
              <div class="section-label">GO TO</div>
              <div class="stack" style="margin-top:var(--space-3)">
                <a class="row-between" href="#/attributes?entity=${e.key}" style="font-size:14px">
                  Attributes (${e.count}) <span aria-hidden="true" style="color:var(--text-tertiary)">→</span></a>
                ${hasGrid ? `
                  <a class="row-between" href="#/entities/${e.key}/grid" style="font-size:14px;border-top:1px solid var(--bg-muted);padding-top:var(--space-3)">
                    Grid layout <span aria-hidden="true" style="color:var(--text-tertiary)">→</span></a>` : ""}
                <span class="row-between" data-unbuilt="lifecycle designer"
                      style="font-size:14px;border-top:1px solid var(--bg-muted);padding-top:var(--space-3)">
                  Lifecycle <span aria-hidden="true" style="color:var(--text-tertiary)">→</span></span>
                <span class="row-between" data-unbuilt="entity permissions"
                      style="font-size:14px;border-top:1px solid var(--bg-muted);padding-top:var(--space-3)">
                  Permissions <span aria-hidden="true" style="color:var(--text-tertiary)">→</span></span>
              </div>
            </div>
          </div>
        </div>
      </div>`,
  };
}

/* ══ screen: /entities/order-line/grid ══════════════════════════ */
const G_COLS = "44px 150px 220px 60px 60px 100px 70px 110px 130px 80px 80px";

function gridLayout(route) {
  const role = currentRole(route);
  const e = ENTITIES.find(x => x.key === route.params.key);
  if (!e || e.key !== "order-line") {
    return {
      crumbs: [{ label:"Entities", path:"/entities" }, { label:"Grid layout" }],
      html: `<div class="page"><div class="empty">
        <div class="empty-title">No grid layout for this entity</div>
        <div class="empty-sub">Only Order Line uses a line grid. Other entities capture one record at a time.</div>
        <a class="btn-text" href="#/entities/order-line/grid">Open Order Line grid</a>
      </div></div>`,
    };
  }

  const rowCount = parseInt(route.query.get("rows") || "0", 10);
  const sourceRows = rowCount > 0 ? seedGridRows(rowCount) : GRID_ROWS;

  let lastGroup = null;
  const rows = sourceRows.map((r, ri) => {
    const groupHeader = r.group !== lastGroup
      ? (lastGroup = r.group,
         `<div class="ggroup"><span aria-hidden="true" style="color:var(--text-tertiary);font-size:10px">▾</span>${esc(r.group)}</div>`)
      : "";
    return groupHeader + `
      <div class="grow" role="row" style="display:grid;grid-template-columns:${G_COLS};${r.error ? "box-shadow:inset 3px 0 0 var(--error-main)" : ""}">
        <div class="gcell num" role="gridcell" data-r="${ri}" data-c="0" tabindex="${ri === 0 ? 0 : -1}" style="color:var(--text-tertiary)">${r.n}</div>
        <div class="gcell mono" role="gridcell" tabindex="-1" data-r="${ri}" data-c="1" data-ref="1" style="font-size:12px">${esc(r.sku)}</div>
        <div class="gcell ellip" role="gridcell" tabindex="-1" data-r="${ri}" data-c="2" style="box-shadow:3px 0 0 var(--border-hairline)">${esc(r.desc)}</div>
        <div class="gcell num r" role="gridcell" tabindex="-1" data-r="${ri}" data-c="3"${r.error ? ' style="border:1px solid var(--error-main)"' : ""}>${r.qty}</div>
        <div class="gcell" role="gridcell" tabindex="-1" data-r="${ri}" data-c="4" style="color:var(--text-secondary)">${esc(r.uom)}</div>
        <div class="gcell num r" role="gridcell" tabindex="-1" data-r="${ri}" data-c="5">${esc(r.unit)}</div>
        <div class="gcell num r" role="gridcell" tabindex="-1" data-r="${ri}" data-c="6"${r.error ? ' style="border:1px solid var(--warning-main)"' : ""}>${esc(r.disc)}</div>
        <div class="gcell num r" role="gridcell" tabindex="-1" data-r="${ri}" data-c="7" style="font-weight:600">${esc(r.ext)}</div>
        <div class="gcell" role="gridcell" tabindex="-1" data-r="${ri}" data-c="8" style="color:${r.availTone === "warn" ? "var(--warning-dark)" : "var(--success-dark)"}">${esc(r.avail)}</div>
        <div class="gcell" role="gridcell" tabindex="-1" data-r="${ri}" data-c="9" style="color:var(--text-secondary)">${esc(r.ship)}</div>
        <div class="gcell" role="gridcell" tabindex="-1" data-r="${ri}" data-c="10" style="color:var(--text-secondary)">${esc(r.wh)}</div>
      </div>` + (r.error ? `
      <div style="background:var(--error-bg);box-shadow:inset 3px 0 0 var(--error-main);padding:var(--space-1) var(--space-4);font-size:13px;color:var(--error-dark)">
        Quantity must be a multiple of 6 (case pack). Nearest valid: 6 or 12.
      </div>
      <div style="background:var(--error-bg);box-shadow:inset 3px 0 0 var(--error-main);padding:0 var(--space-4) var(--space-2);font-size:12px;color:var(--warning-dark);border-bottom:1px solid var(--border-hairline)">
        48% discount exceeds your 40% authority — needs approval.
      </div>` : "");
  }).join("");

  return {
    crumbs: [
      { label:"Entities", path:"/entities" },
      { label:"Order Line", path:"/entities/order-line" },
      { label:"Grid layout" },
    ],
    html: `
      <div class="page">
        ${pageHead("Order Line", "How order lines are entered and validated. Forms will render this grid.", `
          <button class="btn" ${inert("grid preview")}>Preview</button>
          ${(() => { const g = gated(role, "edit", "save grid layout");
             return `<button class="btn btn-primary" ${g.attrs}>Save grid</button>`; })()}`)}

        ${entityTabs(e, "grid")}

        <div class="two-col">
          <div class="col">
            <div class="grid-wrap" role="grid" aria-label="Order line grid"
                 aria-rowcount="${sourceRows.length + 1}" aria-colcount="11">
              <!-- Entry toolbar: the ways a rep can add a line. Mirrors ENTRY MODES in the rail. -->
              <div class="row" style="padding:var(--space-3) var(--space-4);border-bottom:1px solid var(--border-hairline);gap:var(--space-3)">
                <div class="row" style="flex:1;max-width:420px;background:var(--bg-surface);border:1px solid var(--border-default);border-radius:var(--radius-sm);padding:var(--space-2) var(--space-3)">
                  <svg width="15" height="12" viewBox="0 0 15 12" aria-hidden="true"><g fill="var(--text-tertiary)"><rect x="0" y="0" width="1.4" height="12"></rect><rect x="2.6" y="0" width="0.8" height="12"></rect><rect x="4.4" y="0" width="1.8" height="12"></rect><rect x="7" y="0" width="0.8" height="12"></rect><rect x="8.8" y="0" width="1.4" height="12"></rect><rect x="11" y="0" width="0.8" height="12"></rect><rect x="12.6" y="0" width="1.8" height="12"></rect></g></svg>
                  <span style="font-size:14px;color:var(--text-tertiary)">Scan or type a SKU</span>
                </div>
                <button class="btn btn-sm" ${inert("browse catalogue")}>Browse catalogue</button>
                <button class="btn-text" ${inert("paste from spreadsheet")}>Paste from spreadsheet</button>
                <span class="num" style="margin-left:auto;font-size:12px;color:var(--text-tertiary)">3 of 500 lines</span>
              </div>

              <div class="ghead" style="display:grid;grid-template-columns:${G_COLS}">
                <div>#</div><div>SKU</div><div style="box-shadow:3px 0 0 var(--border-hairline)">DESCRIPTION</div>
                <div class="r">QTY</div><div>UOM</div><div class="r">UNIT PRICE</div><div class="r">DISC %</div>
                <div class="r">EXT. PRICE</div><div>AVAILABILITY</div><div>SHIP DATE</div><div>WAREHOUSE</div>
              </div>
              ${rows}

              <!-- Type-ahead entry state: row 4 mid-keystroke, with the focus ring and match list. -->
              <div class="grow" style="display:grid;grid-template-columns:${G_COLS};position:relative;border-bottom:none">
                <div class="num" style="color:var(--text-tertiary)">4</div>
                <div style="padding:0 var(--space-1)">
                  <span class="ta-input mono">${esc(GRID_TYPEAHEAD.query)}</span>
                </div>
                <div style="box-shadow:3px 0 0 var(--border-hairline)"></div>
                <div></div><div></div><div></div><div></div><div></div><div></div><div></div><div></div>
                <div class="ta-menu">
                  ${GRID_TYPEAHEAD.results.map(r => `
                    <div class="ta-item${r.selected ? " is-on" : ""}">
                      <span class="ta-thumb"></span>
                      <span style="flex:1;min-width:0">
                        <span class="mono ellip" style="display:block;font-size:12px">${esc(r.sku)}</span>
                        <span class="ellip" style="display:block;font-size:13px;color:var(--text-secondary)">${esc(r.desc)}
                          <span style="color:var(--text-tertiary)">· ${esc(r.price)} · ${esc(r.avail)}</span></span>
                      </span>
                    </div>`).join("")}
                </div>
              </div>
              <div class="gtotals">
                ${GRID_TOTALS.map(t => `
                  <div class="gtot">
                    <span class="gtot-l">${esc(t.label)}</span>
                    <span class="gtot-v num" ${t.grand ? 'style="font-size:16px"' : ""}>${esc(t.value)}</span>
                  </div>`).join("")}
                <span class="badge badge-error badge-sm" style="margin-left:auto">
                  <span class="dot" style="background:var(--error-main)"></span>1 blocking error</span>
              </div>
            </div>

            <div class="panel">
              <div class="section-label">VALIDATION</div>
              ${GRID_VALIDATION.map(v => `
                <div style="margin-top:var(--space-3)">
                  <div class="stat-label">${esc(v.title)}</div>
                  ${v.rules.map(r => `
                    <div class="rule-row">
                      <div>
                        <div class="rule-name">${esc(r.name)}</div>
                        <div class="rule-expr mono">${esc(r.expr)}</div>
                      </div>
                      <span class="badge badge-sm ${r.sev === "Blocking" ? "badge-error" : "badge-warning"}">${esc(r.sev)}</span>
                    </div>`).join("")}
                </div>`).join("")}
            </div>
          </div>

          <div class="side">
            <div class="panel">
              <div class="section-label">COLUMNS</div>
              <div class="stack" style="margin-top:var(--space-3)">
                ${GRID_COLUMNS.map(c => `
                  <div class="row-between">
                    <div style="min-width:0">
                      <div class="row" style="gap:var(--space-1)">
                        <span style="font-size:14px">${esc(c.label)}</span>
                        ${c.computed ? `<span style="font-size:9px;color:var(--text-tertiary)">ƒ</span>` : ""}
                        ${c.roleGated ? `<span class="badge badge-info badge-sm">Role-gated</span>` : ""}
                      </div>
                      <div class="mono ellip" style="font-size:11px;color:var(--text-tertiary)">${esc(c.name)}</div>
                    </div>
                    ${c.pin ? `<span style="color:var(--primary-main)">📌</span>` : ""}
                  </div>`).join("")}
              </div>
            </div>

            <div class="panel">
              <div class="section-label">ENTRY MODES</div>
              <div class="stack" style="margin-top:var(--space-3)">
                ${ENTRY_MODES.map(m => `
                  <div class="row-between">
                    <div style="min-width:0">
                      <div style="font-size:14px">${esc(m.name)}</div>
                      <div class="stat-label">${esc(m.desc)}</div>
                    </div>
                    <span class="${cx("toggle", m.on && "is-on")}" ${inert("entry mode: " + m.name.toLowerCase())}></span>
                  </div>`).join("")}
              </div>
            </div>

            <div class="panel">
              <div class="section-label">GROUPING</div>
              <div class="stack" style="margin-top:var(--space-3)">
                ${GRID_GROUPING.map(g => `
                  <label class="row" style="font-size:14px;cursor:pointer" ${inert("grouping: " + g.label.toLowerCase())}>
                    <span class="${cx("radio", g.sel && "is-on")}"></span>${esc(g.label)}
                  </label>`).join("")}
                <label class="row" style="font-size:14px;cursor:pointer;margin-top:var(--space-1)" ${inert("group subtotals")}>
                  <span class="check is-on">✓</span>Show subtotals on group headers
                </label>
              </div>
            </div>

            <div class="panel">
              <div class="section-label">TOTALS FOOTER</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--space-2) var(--space-3);margin-top:var(--space-3)">
                ${GRID_TOTALS_CONFIG.map(t => `
                  <label class="row" style="font-size:14px;cursor:pointer" ${inert("totals: " + t.label.toLowerCase())}>
                    <span class="${cx("check", t.on && "is-on")}">${t.on ? "✓" : ""}</span>${esc(t.label)}
                  </label>`).join("")}
              </div>
              <label class="row" style="font-size:14px;cursor:pointer;margin-top:var(--space-3)" ${inert("sticky footer")}>
                <span class="toggle is-on"></span>Sticky footer
              </label>
            </div>

            <div class="panel">
              <div class="section-label">ROW ACTIONS</div>
              <div class="stack" style="margin-top:var(--space-3)">
                ${GRID_ROW_ACTIONS.map(a => `
                  <div>
                    <label class="row" style="font-size:14px;cursor:pointer" ${inert("row action: " + a.label.toLowerCase())}>
                      <span class="${cx("check", a.on && "is-on")}">${a.on ? "✓" : ""}</span>${esc(a.label)}
                    </label>
                    ${a.note ? `<div class="cfg-note" style="color:var(--warning-dark);padding-left:var(--space-5)">${esc(a.note)}</div>` : ""}
                  </div>`).join("")}
              </div>
            </div>
          </div>
        </div>

        <!-- Phone collapse: the grid becomes a card list. Which three fields survive is
             an explicit choice, not an automatic truncation. -->
        <div class="two-col" style="align-items:flex-start">
          <div class="col">
            <div class="section-label">PHONE COLLAPSE — CARD LIST</div>
            <div class="phone-frame">
              <div class="panel" style="background:var(--bg-muted)">
                <div class="section-label">CARD PRIMARY FIELDS</div>
                <div class="row" style="flex-wrap:wrap;margin-top:var(--space-2)">
                  ${GRID_PHONE.primaryFields.map(f => `<span class="badge mono">${esc(f)}</span>`).join("")}
                </div>
                <div class="cfg-note" style="margin-top:var(--space-2)">${esc(GRID_PHONE.note)}</div>
              </div>
              ${GRID_PHONE.cards.map(c => `
                <div class="phone-card">
                  <div style="font-size:14px;font-weight:500">${esc(c.desc)}</div>
                  <div class="mono" style="font-size:12px;color:var(--text-tertiary)">${esc(c.sku)}</div>
                  <div class="row-between" style="margin-top:var(--space-1)">
                    <span class="num" style="font-size:14px">${esc(c.line)}</span>
                    <span aria-hidden="true" style="color:var(--text-tertiary)">›</span>
                  </div>
                </div>`).join("")}
            </div>
          </div>

          <!-- Engineering contracts. Requirements, not design notes — they stay on screen. -->
          <div class="col">
            <div class="section-label">CONTRACTS</div>
            <div class="stack">
              ${GRID_CONTRACTS.map(c => `
                <div class="panel" style="background:var(--bg-muted)">
                  <div style="font-size:14px;line-height:1.5">
                    <b style="font-weight:500">${esc(c.label)}:</b> ${esc(c.text)}
                  </div>
                </div>`).join("")}
            </div>
          </div>
        </div>
      </div>`,
  };
}

/* ══ render ═════════════════════════════════════════════════════ */
function notFound(route) {
  return {
    crumbs: [{ label:"Not found" }],
    html: `<div class="page"><div class="empty">
      <div class="empty-title">Page not found</div>
      <div class="empty-sub">The address ${esc(route.path)} doesn't match a page in this portal. It may have been mistyped or the link may be out of date.</div>
      <a class="btn-text" href="#/attributes">Go to attributes</a>
    </div></div>`,
  };
}

function render() {
  const route = parse();
  let view, overlay = "";

  switch (route.name) {
    case "attributes":      view = attributeList(route); break;
    case "attributes.new":
      view = attributeList(route);
      overlay = wizardSheet(route);
      view = { ...view, crumbs: [
        { label:"Data Model", path:"/attributes" },
        { label:"Attributes", path:"/attributes" },
        { label:"New attribute" },
      ]};
      break;
    case "attributes.show": view = attributeDetail(route); break;
    case "entities":        view = entityList(route); break;
    case "entities.show":   view = entityOverview(route); break;
    case "entities.grid":   view = gridLayout(route); break;
    default:                view = notFound(route);
  }

  const hadOverlay = !!document.querySelector(".sheet,.drawer,.confirm");
  if (overlay && !hadOverlay) lastFocused = document.activeElement;

  document.getElementById("app").innerHTML =
    rail(route) + `<div class="main">` + topbar(view.crumbs, route) + view.html + `</div>` + overlay;

  /* Overlays trap focus; closing one restores focus to whatever opened it. */
  const dialog = document.querySelector(".sheet,.drawer,.confirm");
  if (dialog) trapFocus(dialog);
  else if (hadOverlay) releaseFocus();

  document.title = view.crumbs.map(c => c.label).join(" · ") + " — WizOrder Admin";
  if (!overlay) window.scrollTo(0, 0);
}

/* ══ events (delegated, survives re-render) ═════════════════════ */
document.addEventListener("click", (e) => {
  const d = e.target.closest("[data-unbuilt]");
  /* dataset already decodes HTML entities, so "users &amp; roles" logs as "users & roles". */
  if (d) { e.preventDefault(); deferred(d.dataset.unbuilt); return; }

  if (e.target.closest("[data-close-confirm]")) {
    e.preventDefault();
    const r = parse();
    const q = new URLSearchParams(r.query);
    q.delete("confirm");
    go(r.path + (q.toString() ? "?" + q.toString() : ""));
    return;
  }

  if (e.target.closest("[data-close-sheet]"))  { e.preventDefault(); go("/attributes"); return; }
  if (e.target.closest("[data-close-panel]"))  {
    e.preventDefault();
    go("/attributes/" + parse().params.name);
    return;
  }

  const used = e.target.closest("[data-used]");
  if (used) { e.preventDefault(); go(`/attributes/${used.dataset.used}?panel=dependencies`); return; }

  /* Type filter dropdown: toggle open, and close when clicking away. */
  const tf = e.target.closest("[data-typefilter]");
  if (tf) {
    e.preventDefault();
    const q = parse().query;
    const open = q.get("typeopen") === "1";
    const n = new URLSearchParams(q);
    if (open) n.delete("typeopen"); else n.set("typeopen", "1");
    go("/attributes?" + n.toString());
    return;
  }
  if (parse().query.get("typeopen") === "1" && !e.target.closest(".menu")) {
    const n = new URLSearchParams(parse().query);
    n.delete("typeopen");
    go("/attributes?" + n.toString());
    /* fall through so the click still does whatever else it was going to do */
  }

  const clear = e.target.closest("[data-filter-clear]");
  if (clear) {
    e.preventDefault(); e.stopPropagation();
    const q = new URLSearchParams(parse().query);
    q.delete("filter"); q.delete("typeopen");
    go("/attributes?" + q.toString());
    return;
  }

  const stat = e.target.closest("[data-filter]");
  if (stat) {
    const q = new URLSearchParams(parse().query);
    const next = q.get("filter") === stat.dataset.filter ? "" : stat.dataset.filter;
    if (next) q.set("filter", next); else q.delete("filter");
    q.delete("typeopen");
    go("/attributes?" + q.toString());
    return;
  }

  const row = e.target.closest("[data-attr]");
  if (row) { go("/attributes/" + row.dataset.attr); return; }
});

/* ══ LINE GRID KEYBOARD CONTRACT ════════════════════════════════
   The contract printed on the screen, made real:
     arrows      move between cells
     Tab         advances to the next cell (Shift+Tab back), wrapping across rows
     Enter       creates a new row below and focuses its first cell
     type-ahead  typing in a reference cell (SKU) opens a match list
     Esc         reverts the current cell to its committed value
   Focus is always visible: 2px --border-focus at 2px offset (see .gcell:focus).
   Roving tabindex keeps exactly one cell in the tab order, so the grid is a single
   tab stop from outside and fully navigable from inside. */
function gridCells() {
  return [...document.querySelectorAll(".gcell")];
}
function focusCell(r, c) {
  const el = document.querySelector(`.gcell[data-r="${r}"][data-c="${c}"]`);
  if (!el) return false;
  gridCells().forEach(x => x.setAttribute("tabindex", "-1"));
  el.setAttribute("tabindex", "0");
  el.focus();
  /* Keep the focused cell in view without yanking the whole page. */
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}

document.addEventListener("keydown", (e) => {
  const cell = e.target.closest && e.target.closest(".gcell");
  if (!cell) return;

  const r = +cell.dataset.r, c = +cell.dataset.c;
  const maxC = 10;
  const rows = new Set(gridCells().map(x => +x.dataset.r));
  const maxR = Math.max(...rows);

  /* Esc reverts the cell being edited. */
  if (e.key === "Escape") {
    if (cell.dataset.editing) {
      closeTypeahead();
      cell.textContent = cell.dataset.committed || "";
      delete cell.dataset.editing;
      delete cell.dataset.query;
      cell.classList.remove("is-editing");
      e.preventDefault();
    }
    return;
  }

  /* Enter creates a new row below and lands on its first cell. */
  if (e.key === "Enter") {
    e.preventDefault();
    addGridRow(r);
    return;
  }

  const move = {
    ArrowRight: [0, 1], ArrowLeft: [0, -1],
    ArrowDown: [1, 0],  ArrowUp: [-1, 0],
  }[e.key];

  if (move) {
    e.preventDefault();
    const nr = Math.max(0, Math.min(maxR, r + move[0]));
    const nc = Math.max(0, Math.min(maxC, c + move[1]));
    focusCell(nr, nc);
    return;
  }

  if (e.key === "Tab") {
    /* Tab advances cell by cell, wrapping to the next row — leaving the grid only
       at its very last cell, so a keyboard user is never trapped. */
    const fwd = !e.shiftKey;
    let nr = r, nc = c + (fwd ? 1 : -1);
    if (nc > maxC) { nc = 0; nr = r + 1; }
    if (nc < 0)    { nc = maxC; nr = r - 1; }
    if (nr < 0 || nr > maxR) return;   /* fall through: leave the grid */
    e.preventDefault();
    focusCell(nr, nc);
    return;
  }

  /* Type-to-search inside a reference cell. */
  if (cell.dataset.ref && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    if (!cell.dataset.editing) {
      cell.dataset.editing = "1";
      cell.dataset.committed = cell.textContent;
      cell.dataset.query = "";
      cell.classList.add("is-editing");
    }
    cell.dataset.query += e.key;
    renderCellQuery(cell);
    openTypeahead(cell);
  }
});

/* The cell shows only what was typed. Read the query from the dataset, never from
   textContent — the match list is a child of the cell and would pollute it. */
function renderCellQuery(cell) {
  const menu = cell.querySelector("#live-typeahead");
  cell.textContent = cell.dataset.query || "";
  if (menu) cell.appendChild(menu);
}

/* Match list for a reference cell. Built from the seeded catalogue so it responds
   to what was actually typed. */
function openTypeahead(cell) {
  closeTypeahead();
  const q = (cell.dataset.query || "").trim().toUpperCase();
  if (!q) return;
  const pool = GRID_TYPEAHEAD.results.concat(
    SKU_STEMS.map(s => ({ sku: s[0] + "-0001", desc: s[1] + ", " + s[2], price: "$—", avail: "In stock" })));
  const hits = pool.filter(x => x.sku.toUpperCase().includes(q)).slice(0, 5);
  if (!hits.length) return;
  const menu = document.createElement("div");
  menu.className = "ta-menu";
  menu.id = "live-typeahead";
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-label", "Matching products");
  menu.innerHTML = hits.map((x, i) => `
    <div class="ta-item${i === 0 ? " is-on" : ""}" role="option" aria-selected="${i === 0}">
      <span class="ta-thumb"></span>
      <span style="flex:1;min-width:0">
        <span class="mono ellip" style="display:block;font-size:12px">${esc(x.sku)}</span>
        <span class="ellip" style="display:block;font-size:13px;color:var(--text-secondary)">${esc(x.desc)}</span>
      </span>
    </div>`).join("");
  cell.style.position = "relative";
  cell.appendChild(menu);
  cell.setAttribute("aria-expanded", "true");
}
function closeTypeahead() {
  const m = document.getElementById("live-typeahead");
  if (m) {
    const host = m.parentElement;
    m.remove();
    if (host) host.removeAttribute("aria-expanded");
  }
}

/* Enter appends a row. Kept in the DOM rather than re-rendering, so focus survives. */
function addGridRow(afterRow) {
  const rowEls = [...document.querySelectorAll(".grow[role='row']")];
  const model = rowEls.find(x => x.querySelector(`.gcell[data-r="${afterRow}"]`)) || rowEls[rowEls.length - 1];
  if (!model) return;
  const maxR = Math.max(...gridCells().map(x => +x.dataset.r));
  const nr = maxR + 1;
  const clone = model.cloneNode(true);
  clone.querySelectorAll(".gcell").forEach((cellEl, i) => {
    cellEl.dataset.r = String(nr);
    cellEl.setAttribute("tabindex", "-1");
    cellEl.classList.remove("is-editing");
    delete cellEl.dataset.editing;
    cellEl.textContent = i === 0 ? String(nr + 1) : "";
  });
  model.parentElement.insertBefore(clone, model.nextSibling);
  focusCell(nr, 0);
  announce(`Row ${nr + 1} added`);
}

/* Keyboard: rows and stat cards are operable; Esc closes overlays. */
document.addEventListener("keydown", (e) => {
  /* Space toggles a row's checkbox; Enter opens the row. Distinct actions, as in
     every table a user has met before. */
  const box = e.target.closest && e.target.closest("[data-select]");
  if (box && (e.key === " " || e.key === "Enter")) {
    e.preventDefault(); e.stopPropagation();
    const on = box.getAttribute("aria-checked") !== "true";
    box.setAttribute("aria-checked", String(on));
    box.classList.toggle("is-on", on);
    box.textContent = on ? "✓" : "";
    const row = box.closest(".trow");
    if (row) { row.classList.toggle("is-selected", on); row.setAttribute("aria-selected", String(on)); }
    const n = document.querySelectorAll('[data-select][aria-checked="true"]').length;
    announce(`${n} attribute${n === 1 ? "" : "s"} selected`);
    return;
  }

  if (e.key === "Enter" || e.key === " ") {
    const t = e.target.closest("[data-attr],[data-filter]");
    if (t) { e.preventDefault(); t.click(); }
  }
  if (e.key === "Escape") {
    const r = parse();
    /* Confirmation is the topmost layer, so Esc dismisses it first. */
    if (r.query.get("confirm")) {
      const q = new URLSearchParams(r.query);
      q.delete("confirm");
      go(r.path + (q.toString() ? "?" + q.toString() : ""));
    }
    else if (r.name === "attributes.new") go("/attributes");
    else if (r.query.get("panel")) go("/attributes/" + r.params.name);
  }
});

window.addEventListener("hashchange", render);
window.addEventListener("DOMContentLoaded", render);
if (document.readyState !== "loading") render();
