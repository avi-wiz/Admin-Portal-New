/* Prototype data — lifted from the approved design screens.
   No new content invented; counts and copy match the designs. */

/* ══ ROLES ══════════════════════════════════════════════════════
   The portal ships to the internal implementation team first, then to tenant admins.
   Every screen reads the current role rather than assuming full privileges.
   Ranked: a higher rank implies every capability of the ranks below it. */
const ROLES = [
  { key:"implementation_staff", label:"Implementation staff", rank:5,
    blurb:"WizCommerce staff configuring a tenant." },
  { key:"data_model_owner",     label:"Data model owner",     rank:4,
    blurb:"Owns the shape of the model. The only role that can delete or migrate." },
  { key:"schema_admin",         label:"Schema admin",         rank:3,
    blurb:"Creates and edits attributes and entities." },
  { key:"form_designer",        label:"Form designer",        rank:2,
    blurb:"Arranges fields on forms. Cannot change the model." },
  { key:"requester",            label:"Requester",            rank:1,
    blurb:"Requests changes for someone else to make." },
  { key:"auditor",              label:"Auditor",              rank:0,
    blurb:"Read-only access for review and compliance." },
];

const DEFAULT_ROLE = "implementation_staff";

/* Capability → who may do it. Deliberately small: a reduced permission model is
   easier to reason about than a matrix nobody reads.
   `roles` lists the exact roles allowed; `minRank` allows that rank and above. */
const CAPABILITIES = {
  "delete":     { label:"Delete",                 roles:["data_model_owner","implementation_staff"],
                  requires:"Data model owner" },
  "migrate":    { label:"Change type (migration)", roles:["data_model_owner","implementation_staff"],
                  requires:"Data model owner" },
  "create":     { label:"Create",                 minRank:3, requires:"Schema admin" },
  "edit":       { label:"Edit",                   minRank:3, requires:"Schema admin" },
  "deprecate":  { label:"Deprecate or archive",   minRank:3, requires:"Schema admin" },
};

function roleOf(key) { return ROLES.find(r => r.key === key) || ROLES[0]; }

/* Can `roleKey` perform `capability`? */
function can(roleKey, capability) {
  const c = CAPABILITIES[capability];
  if (!c) return true;
  const r = roleOf(roleKey);
  if (c.roles) return c.roles.includes(roleKey);
  return r.rank >= c.minRank;
}

/* ══ OWNERSHIP ══════════════════════════════════════════════════
   Who owns a definition, and therefore who may change it.
     standard — WizOrder's own model. Tenants cannot edit the definition.
     tenant   — created by the tenant's own team.
     app      — owned by an external system; uses the integration-managed treatment. */
const OWNERSHIP = {
  standard: { kind:"standard", label:"WizOrder standard", lock:true,
              reason:"Part of the WizOrder standard model. Its definition is managed by WizCommerce and can't be edited here." },
  tenant:   { kind:"tenant",   label:"Your team", lock:false,
              reason:"" },
  app:      { kind:"app",      label:"App", lock:true,
              reason:"Owned by an external system. Change it there and the update flows back here." },
};

function ownershipOf(o) {
  if (!o) return OWNERSHIP.standard;
  if (typeof o === "string") return OWNERSHIP[o] || OWNERSHIP.standard;
  /* { kind:"app", app:"NetSuite" } → label becomes "App: NetSuite" */
  const base = OWNERSHIP[o.kind] || OWNERSHIP.standard;
  return o.app ? { ...base, label: base.label + ": " + o.app,
                   reason: `Owned by ${o.app}. Change it in ${o.app} and the update flows back here.` }
               : base;
}

/* All standard-model entities. Tenant-created entities would carry ownership:"tenant". */
const ENTITIES = [
  { key:"order",      name:"Order",      value:"order",      count:214, domain:"Commercial" , ownership:"standard" },
  { key:"order-line", name:"Order Line", value:"order_line", count:96,  domain:"Fulfilment" },
  { key:"quote",      name:"Quote",      value:"quote",      count:88,  domain:"Commercial" },
  { key:"product",    name:"Product",    value:"product",    count:247, domain:"Catalogue"  , ownership:"standard" },
  { key:"variant",    name:"Variant",    value:"variant",    count:132, domain:"Catalogue"  , ownership:"standard" },
  { key:"customer",   name:"Customer",   value:"customer",   count:176, domain:"Party"      , ownership:"standard" },
  { key:"contact",    name:"Contact",    value:"contact",    count:61,  domain:"Party"      },
  { key:"address",    name:"Address",    value:"address",    count:24,  domain:"Party"      },
  { key:"price-list", name:"Price List", value:"price_list", count:38,  domain:"Commercial" },
  { key:"invoice",    name:"Invoice",    value:"invoice",    count:71,  domain:"Commercial" },
  { key:"payment",    name:"Payment",    value:"payment",    count:29,  domain:"Commercial" },
  { key:"shipment",   name:"Shipment",   value:"shipment",   count:44,  domain:"Fulfilment" },
  { key:"return",     name:"Return",     value:"return_doc", count:33,  domain:"Fulfilment" },
];

const DOMAIN_TONE = {
  Commercial: "warning", Party: "info", Catalogue: "success", Fulfilment: "warning",
};

/* [label, name, type, group, writtenBy, usedIn, fill, access, accessKind, owner, state, checked, ownership] */
const RAW = [
  ["Order number","order_number","Short text","Identifiers",[["Manual","n"]],340,100,"Read-only","w","R. Iyer","Active",false,"standard"],
  ["Order total","order_total","Money (USD, half-even, 2dp)","Totals",[["Computed","c"]],218,100,"Read-only","w","Finance Ops","Active",false,"standard"],
  ["Requested ship date","requested_ship_date","Date","Fulfilment",[["Manual","n"],["Import","n"]],94,91,"Everyone","w","S. Chandolia","Active",false,"standard"],
  ["Customer PO number","customer_po_number","Short text","Identifiers",[["Manual","n"]],41,68,"Everyone","w","S. Chandolia","Active",false,"standard"],
  ["Ship-to address","ship_to_address","Address (shipping)","Fulfilment",[["Manual","n"]],76,99,"Everyone","w","R. Iyer","Active",false,"standard"],
  ["Payment terms","payment_terms","Option list (single) · 9 options","Commercial",[["Mirror","n"]],63,97,"Admins only","w","Finance Ops","Active",false,"standard"],
  ["Discount %","discount_percent","Percent (discount, cap 40%)","Commercial",[["Manual","n"]],52,44,"Admins only","w",null,"Active",false,"standard"],
  ["Rep of record","rep_of_record","User reference","Ownership",[["Manual","n"]],88,100,"Everyone","w","R. Iyer","Active",false,"standard"],
  ["NetSuite sync status","netsuite_sync_status","Option list (single) · 6 options","Integration",[["NetSuite","i"]],12,82,"Integration-managed","i",null,"Active",false,{kind:"app",app:"NetSuite"}],
  ["Trade show notes","trade_show_notes","Long text","Sales ops",[["Manual","n"]],0,3.1,"Everyone","w",null,"Active",true,"tenant"],
  ["Order channel legacy","order_channel_v2","Short text","Sales ops",[["Import","n"]],1,0.4,"Everyone","w","I. Matheen","Deprecated",true,"tenant"],
  ["Freight estimate old","freight_est","Decimal (2dp)","Totals",[["Manual","n"]],0,0.2,"Everyone","w",null,"Archived",true,"tenant"],
];

const initials = (n) => {
  if (!n) return "";
  const p = n.replace(".", "").split(/\s+/).filter(Boolean);
  return (p[0][0] + (p[1] ? p[1][0] : "")).toUpperCase();
};

const ATTRIBUTES = RAW.map(r => {
  const [label,name,type,group,wb,usedIn,fill,access,ak,owner,state,checked,ownership] = r;
  return {
    label, name, type, group,
    writtenBy: wb.map(([t,k]) => ({ text:t, kind:k })),
    usedIn, fill, access, integrationManaged: ak === "i",
    owner, initials: initials(owner), state, checked,
    entity: "order",
    ownership: ownershipOf(ownership),
  };
});

const SUMMARY = [
  { num:"214", label:"Total attributes",   filter:null,         tone:"" },
  { num:"63",  label:"Fill rate below 5%", filter:"lowfill",    tone:"" },
  { num:"11",  label:"No declared owner",  filter:"noowner",    tone:"warn" },
  { num:"9",   label:"Deprecated",         filter:"deprecated", tone:"" },
];

const FILTER_DIMS = ["Group","Type","Written by","Used in","Fill rate","State","Owner","PII class"];

/* The Type filter offers exactly the 17 kept types — no removed or collapsed names. */
const TYPE_FILTER_OPTIONS = () => TYPE_NAMES;

/* ── Attribute detail (payment_terms) ───────────────────────────── */
const DETAIL = {
  label: "Payment terms",
  name: "payment_terms",
  entity: "Order",
  type: "Option list (single)",
  managed: "WizOrder standard",
  state: "Active",
  definition: [
    { k:"Business definition", v:"Net terms agreed with the retailer for this order, snapshot from the customer record at submit. Governs dunning and AR aging." },
    { k:"Owner", v:"Finance Ops" },
    { k:"Type", v:"Option list (single) · 9 options", locked:true, reason:"Type is fixed once an attribute is active." },
    { k:"Internal name", v:"payment_terms", locked:true, mono:true },
    { k:"Cardinality", v:"Single", locked:true },
    { k:"Group", v:"Commercial" },
    { k:"Attribute set", v:"None" },
    { k:"Write sources", v:"Mirror (from Customer), Import" },
    { k:"Required", v:"At transition “Submitted”" },
    { k:"Default", v:"Inherit from Customer" },
    { k:"PII class", v:"Financial" },
    { k:"Historisation", v:"Snapshot on commit" },
    { k:"Access", v:"Admins only" },
  ],
  stats: [
    { num:"63",  label:"Places used" },
    { num:"97%", label:"Fill rate" },
    { num:"9",   label:"Options, 2 unused" },
    { num:"340", label:"Records with a value" },
  ],
};

/* Dependency LIST (v1) — not the full explorer. */
const DEPENDENCIES = {
  total: 63, surfaces: 9,
  verdict: {
    state: "review",
    head: "Review needed",
    text: "2 automations write to this attribute and 1 integration maps to it. Repoint those before you change the option list.",
    action: "Run impact check",
  },
  groups: [
    { name:"Forms", count:7, deferred:"form builder", items:[
      { name:"Order — Rep app — Trade show", meta:"v12 · Published" },
      { name:"Order — Buyer portal — Standard", meta:"v8 · Published" },
      { name:"Order — Back office — CSR", meta:"v21 · Published" },
      { name:"Quote — Rep app", meta:"v5 · Draft" },
    ]},
    { name:"Layouts", count:4, deferred:"layouts", items:[] },
    { name:"Validation rules", count:2, items:[
      { name:"Discount over 40% needs approval", meta:"Owner RevOps" },
      { name:"Terms must match customer agreement", meta:"Owner Finance Ops" },
    ]},
    { name:"Automations — writes", count:2, warn:true, deferred:"automation", items:[
      { name:"Apply customer terms on order create", meta:"Owner RevOps · last ran 2h ago" },
      { name:"Trade show 60-day terms override", meta:"Owner S. Chandolia · last ran 6d ago" },
    ]},
    { name:"Automations — reads", count:5, deferred:"automation", items:[] },
    { name:"Computed & rollup attributes", count:3, items:[
      { name:"order_total", meta:"Money · Totals" },
      { name:"ar_aging_bucket", meta:"Computed · Finance" },
      { name:"days_to_pay", meta:"Computed · Finance" },
    ]},
    { name:"Reports & dashboards", count:11, deferred:"reporting", items:[] },
    { name:"Import mappings", count:2, items:[
      { name:"Order import — trade show", meta:"CSV · column K" },
      { name:"Order import — EDI 850", meta:"Segment ITD01" },
    ]},
    { name:"Integration mappings", count:1, integration:true, items:[
      { name:"NetSuite — Terms", meta:"Bidirectional · last sync 2h ago" },
    ]},
    { name:"API consumers", count:24, items:[] },
    { name:"Saved views & filters", count:2, items:[] },
  ],
};

/* ── Create attribute wizard ────────────────────────────────────── */
const WIZARD_STEPS = ["Purpose","Type","Configuration","Rules & access","Review"];

/* Type catalogue — 17 types across 7 families.
   Capability that used to live in separate types now lives in `config` flags,
   surfaced in the wizard's Configuration step. One code path per type, not forty.
   `ex` renders in each type's own display format. */
const TYPE_FAMILIES = [
  { name:"TEXT", types:[
    { name:"Short text", use:"One-line free text", ex:"SO-10432", mono:true,
      config:[
        { kind:"select", label:"Preset", options:["None","Namespaced identifier"],
          sel:0, note:"A namespaced identifier stores keys from other systems as system : value.",
          reveals:{ on:1, fields:[
            { kind:"text", label:"Namespace", value:"netsuite" },
            { kind:"note", text:"Preview: netsuite : 44182" },
          ]}},
      ]},
    { name:"Long text", use:"Multi-line notes", ex:"Left dock, ask for Marco…",
      config:[ { kind:"number", label:"Maximum characters", value:"2000" } ]},
  ]},

  { name:"IDENTIFIER", types:[
    { name:"SKU / Code", use:"Product & item codes", ex:"BRX-SOFA-3S-LIN", mono:true,
      config:[
        { kind:"select", label:"Validation preset",
          options:["None","GTIN-13","GTIN-14","UPC-A","EAN-8","Custom pattern"], sel:0,
          note:"Barcode formats are a validation preset here, not a separate type.",
          reveals:{ on:5, fields:[ { kind:"text", label:"Pattern", value:"^[A-Z]{3}-[A-Z0-9]+$", mono:true } ]}},
        { kind:"check", label:"Must be unique across records", on:true },
      ]},
  ]},

  { name:"NUMERIC", types:[
    { name:"Integer", use:"Whole counts", ex:"12",
      config:[ { kind:"check", label:"Allow negative values", on:false } ]},
    { name:"Decimal", use:"Plain fractional number", ex:"12.50",
      config:[ { kind:"number", label:"Decimal places", value:"2" },
               { kind:"check", label:"Allow negative values", on:false } ]},
    { name:"Money", use:"Amounts a customer pays", ex:"$4,860.00",
      config:[
        { kind:"select", label:"Currency mode", options:["Tenant default","Per record","Fixed"], sel:0 },
        { kind:"select", label:"Rounding rule", options:["Half-even","Half-up","Down"], sel:0 },
        { kind:"number", label:"Decimal places", value:"2" },
        { kind:"check", label:"Tax-inclusive", on:false },
      ]},
    { name:"Quantity", use:"Unit-aware counts", ex:"12 CS (144 EA)",
      config:[ { kind:"select", label:"Unit set", options:["Selling units","Weight","Volume"], sel:0 },
               { kind:"check", label:"Allow fractional quantities", on:false } ]},
    { name:"Percent", use:"Rates & ratios", ex:"12.5%",
      config:[ { kind:"number", label:"Cap (%)", value:"40" },
               { kind:"number", label:"Decimal places", value:"1" } ]},
  ]},

  { name:"CHOICE", types:[
    { name:"Boolean", use:"Yes / no flag", ex:"Yes",
      config:[ { kind:"select", label:"Labels", options:["Yes / No","True / False","On / Off"], sel:0 } ]},
    { name:"Option list (single)", use:"Pick one governed value", ex:"Net 60",
      config:[ { kind:"options", label:"Options" } ]},
    { name:"Option list (multi)", use:"Pick several values", ex:"Net 60, Prepaid",
      config:[ { kind:"options", label:"Options" },
               { kind:"number", label:"Maximum selections", value:"3" } ]},
  ]},

  { name:"REFERENCE", types:[
    { name:"Reference (lookup)", use:"Point at another record", ex:"Whitlock Home Furnishings",
      config:[
        { kind:"select", label:"Target entity",
          options:["Customer","Product","Variant","Price List","Tax Configuration"], sel:0,
          note:"Targeting Tax Configuration replaces the old Tax code type." },
        { kind:"check", label:"Snapshot values at commit", on:false,
          note:"Freezes a copy of the chosen values on the record, so later edits to the source don't rewrite history.",
          reveals:{ on:true, fields:[
            { kind:"picker", label:"Values to freeze",
              chosen:["name","payment_terms","tax_class"],
              available:["credit_limit","price_list","account_manager"] },
          ]}},
      ]},
    { name:"User reference", use:"Point at a user", ex:"R. Iyer",
      config:[ { kind:"select", label:"Restrict to role", options:["Any user","Sales rep","CSR","Admin"], sel:0 } ]},
    { name:"Address", use:"Structured postal address", ex:"4820 Peachtree Rd NE, Atlanta GA",
      config:[ { kind:"select", label:"Address kind", options:["Shipping","Billing","Either"], sel:0 },
               { kind:"check", label:"Require validation before commit", on:true } ]},
  ]},

  { name:"TEMPORAL", types:[
    { name:"Date", use:"Calendar day", ex:"2026-03-14", mono:true,
      config:[
        { kind:"check", label:"Include time", on:false,
          note:"Adds a time component. Timezone semantics must be explicit — a ship date and a payment timestamp are not the same kind of instant.",
          reveals:{ on:true, fields:[
            { kind:"select", label:"Timezone semantics",
              options:["Record-local","Tenant-local","Absolute UTC"], sel:1,
              note:"Record-local: the time as written where the record lives. Tenant-local: your operating timezone. Absolute UTC: a fixed instant." },
          ]}},
      ]},
  ]},

  { name:"FILE", types:[
    { name:"File", use:"Any attached document", ex:"packing-list.pdf", mono:true,
      config:[
        { kind:"number", label:"Maximum size (MB)", value:"25" },
        { kind:"check", label:"Images only", on:false,
          note:"Restricts uploads to image formats and enables preview rendering.",
          reveals:{ on:true, fields:[
            { kind:"select", label:"Aspect ratio", options:["Any","1:1","4:3","16:9"], sel:0 },
            { kind:"text", label:"Minimum resolution", value:"800 × 800" },
          ]}},
      ]},
  ]},

  { name:"DERIVED", types:[
    { name:"Computed", use:"Formula over fields", ex:"= qty × unit_price", mono:true,
      config:[
        { kind:"text", label:"Expression", value:"quantity * unit_price", mono:true },
        { kind:"select", label:"Recalculate", options:["On write","On read","Nightly"], sel:0 },
      ]},
  ]},
];

/* Flat list for the type filter and any place that needs the names. */
const TYPE_NAMES = TYPE_FAMILIES.flatMap(f => f.types.map(t => t.name));

/* Behaviour matrix — one row set per type. Same nine capabilities every time, so
   two types can be compared line by line. `p` = partial, with a reason. */
const MATRIX_ROWS = [
  "Filterable","Sortable","Reportable as a measure","Reportable as a dimension",
  "Usable in automation conditions","Available in forms","Supported in import",
  "Supported in API filters","Works offline",
];

const Y = 1, N = 0;
const BEHAVIOUR = {
  /*                                    filt sort meas dim  auto form imp  api  off */
  "Short text":           { v:[Y,Y,N,Y,Y,Y,Y,Y,Y] },
  "Long text":            { v:[Y,N,N,N,Y,Y,Y,"p",Y],
                            p:{ 7:"Contains-match only, no ranges." } },
  "SKU / Code":           { v:[Y,Y,N,Y,Y,Y,Y,Y,Y] },
  "Integer":              { v:[Y,Y,Y,Y,Y,Y,Y,Y,Y] },
  "Decimal":              { v:[Y,Y,Y,"p",Y,Y,Y,Y,Y],
                            p:{ 3:"Buckets by range, not by value." } },
  "Money":                { v:[Y,Y,Y,"p",Y,Y,Y,Y,Y],
                            p:{ 3:"Groups by currency, not amount." } },
  "Quantity":             { v:[Y,Y,Y,"p",Y,Y,Y,Y,Y],
                            p:{ 3:"Groups by unit, not amount." } },
  "Percent":              { v:[Y,Y,Y,"p",Y,Y,Y,Y,Y],
                            p:{ 3:"Buckets by range, not by value." } },
  "Boolean":              { v:[Y,Y,N,Y,Y,Y,Y,Y,Y] },
  "Option list (single)": { v:[Y,Y,N,Y,Y,Y,Y,Y,Y] },
  "Option list (multi)":  { v:[Y,N,N,"p",Y,Y,Y,Y,Y],
                            p:{ 3:"Groups by each selected value; rows count more than once." } },
  "Reference (lookup)":   { v:[Y,"p",N,Y,Y,Y,Y,Y,"p"],
                            p:{ 1:"Sorts by the target's display field.",
                                8:"Needs a cached copy of the target record." } },
  "User reference":       { v:[Y,Y,N,Y,Y,Y,Y,Y,Y] },
  "Address":              { v:["p","p",N,"p",Y,Y,Y,"p",Y],
                            p:{ 0:"Filters on components, not the whole address.",
                                1:"Sorts by postcode or city, not the whole address.",
                                3:"Groups by city, region or country.",
                                7:"Component-level filters only." } },
  "Date":                 { v:[Y,Y,N,Y,Y,Y,Y,Y,Y] },
  "File":                 { v:["p",N,N,N,"p",Y,"p",N,"p"],
                            p:{ 0:"Filters on presence and filename only.",
                                4:"Conditions can test presence, not contents.",
                                6:"Import carries a URL, not the bytes.",
                                8:"Metadata offline; contents need a connection." } },
  "Computed":             { v:[Y,Y,Y,"p",Y,"p",N,Y,"p"],
                            p:{ 3:"Depends on the expression's result type.",
                                5:"Read-only on forms.",
                                8:"Recalculates when the device reconnects." } },
};

function matrixFor(typeName) {
  const b = BEHAVIOUR[typeName];
  if (!b) return [];
  return MATRIX_ROWS.map((label, i) => {
    const cell = b.v[i];
    return {
      label,
      yes: cell === Y,
      no: cell === N,
      partial: cell === "p",
      reason: (b.p && b.p[i]) || "",
    };
  });
}

/* Money vs Decimal is the most valuable comparison on the screen — it survives. */
const CONFUSED_WITH = {
  "Money": { with:"Decimal",
    text:"looks the same on screen, but it has no currency, no rounding rule, and no tax context. Money is almost always the right choice for anything a customer pays." },
  "Decimal": { with:"Money",
    text:"carries a currency, a rounding rule and tax context. If the number is an amount a customer pays, use Money — Decimal will quietly lose all three." },
  "Integer": { with:"Quantity",
    text:"is unit-aware: 12 CS and 12 EA are different amounts. Use Integer only when the number has no unit." },
  "Quantity": { with:"Integer",
    text:"is a plain count with no unit. If cases, eaches or weight matter, Quantity keeps them attached to the number." },
  "Percent": { with:"Decimal",
    text:"stores 0.125 where Percent stores 12.5% — the same number means different things to reporting and to a form. Percent also carries a cap, so a discount can't quietly exceed authority." },
  "Short text": { with:"SKU / Code",
    text:"adds uniqueness and format validation. If the string identifies a thing rather than describing it, use SKU / Code." },
  "SKU / Code": { with:"Short text",
    text:"is free-form and unvalidated. Use it when the string is prose, not an identifier." },
  "Option list (single)": { with:"Reference (lookup)",
    text:"points at a record that has its own fields, owner and lifecycle. If your options need any of that, they are an entity, not a list." },
  "Option list (multi)": { with:"Option list (single)",
    text:"allows exactly one value. Multi-select changes how the field reports — rows count once per selected value." },
  "Reference (lookup)": { with:"Option list (single)",
    text:"is a fixed list of values with no fields of their own. Use a reference when the target is a real record." },
  "Long text": { with:"Short text",
    text:"is one line and sortable. Long text is neither, and it is not reportable as a dimension." },
  "Boolean": { with:"Option list (single)",
    text:"accommodates a third state later. A Boolean that grows an \"Unknown\" case has to be migrated." },
  "Date": { with:"Date with time",
    text:"is the same type with \"Include time\" switched on. There is no separate date-time type to choose." },
  "User reference": { with:"Reference (lookup)",
    text:"can point at any entity. User reference is scoped to people and can be restricted by role." },
  "Address": { with:"Long text",
    text:"stores an unstructured blob you cannot validate or filter by city. Address keeps components separate." },
  "File": { with:"Short text",
    text:"holding a URL puts the file outside the model, with no size limit, type check or preview." },
  "Computed": { with:"Decimal",
    text:"stores a value someone can edit. Computed is derived on every write and cannot drift from its inputs." },
};

/* Option-count guardrail — stays in v1. Cheap, and it prevents exactly the sprawl
   this portal exists to solve. */
const OPTION_GUARDRAIL = { warnAt: 40, blockAt: 100 };

/* Impact-check results for destructive actions. With change sets deferred, these
   actions confirm inline instead of batching into a review queue — so the verdict
   has to be on screen at the moment of the decision. */
const DEPRECATE_IMPACT = {
  /* Deprecating payment_terms is blocked: automations still write to it. */
  "payment_terms": {
    state: "blocked",
    head: "Blocked",
    text: "You can't deprecate <span class=\"mono\">payment_terms</span> while 2 automations write to it: 'Apply customer terms on order create', 'Trade show 60-day terms override'.",
    action: null,
    detail: [
      { label:"Automations writing to it", count:2 },
      { label:"Published forms binding to it", count:3 },
      { label:"Integration mappings", count:1 },
    ],
  },
  /* A field nothing depends on deprecates cleanly. */
  "clean": {
    state: "ready",
    head: "Safe to deprecate",
    text: "Nothing reads or writes this attribute. Deprecating it hides it from new forms; existing records keep their values.",
    action: null,
    detail: [
      { label:"Automations writing to it", count:0 },
      { label:"Published forms binding to it", count:0 },
      { label:"Records with a value", count:0 },
    ],
  },
  /* Mixed selection: proceed, but say what it costs. */
  "bulk": {
    state: "review",
    head: "Review before deprecating",
    text: "3 attributes selected. 1 is still bound to a published form, which will show a blank field until the form is repointed.",
    action: null,
    detail: [
      { label:"Selected attributes", count:3 },
      { label:"Still bound to published forms", count:1 },
      { label:"Records with a value", count:1 },
    ],
  },
};

const WIZARD_QUESTIONS = [
  { q:"How many values per record?", opts:["One value","Several values"], sel:0 },
  { q:"Does the value come from a governed list of things that have their own fields?", opts:["No","Yes"], sel:0 },
  { q:"Does this apply to every Order, or only some?", opts:["Every Order","Only some"], sel:1 },
];

/* ── Line grid designer (Order Line → Grid layout) ──────────────── */
const GRID_COLUMNS = [
  { label:"#",            name:"line_number",       pin:true },
  { label:"SKU",          name:"variant_sku",       pin:true },
  { label:"Description",  name:"line_description",  pin:true },
  { label:"Qty",          name:"quantity" },
  { label:"UOM",          name:"uom" },
  { label:"Unit price",   name:"unit_price" },
  { label:"Disc %",       name:"discount_percent" },
  { label:"Ext. price",   name:"extended_price",    computed:true },
  { label:"Availability", name:"available_qty",     computed:true },
  { label:"Ship date",    name:"line_ship_date" },
  { label:"Warehouse",    name:"warehouse" },
  { label:"Margin %",     name:"margin_percent",    computed:true, roleGated:true },
];

const ENTRY_MODES = [
  { name:"Type-ahead SKU",        desc:"Match as the rep types a code",             on:true },
  { name:"Barcode scan",          desc:"Uses the device camera on tablet and phone.", on:true },
  { name:"Catalogue browse",      desc:"Pick from the visual product catalogue",    on:true },
  { name:"Paste from spreadsheet",desc:"Paste rows of SKU and quantity",            on:true },
  { name:"Copy previous order",   desc:"Start from a past order for this account",  on:true },
  { name:"CSV upload",            desc:"Upload a formatted line file",              on:false },
  { name:"Quick-order pad",       desc:"Bulk code + qty entry panel",               on:false },
];

const GRID_VALIDATION = [
  { title:"Per cell", rules:[
    { name:"Quantity is a positive number", expr:"quantity > 0", sev:"Blocking" },
  ]},
  { title:"Per row", rules:[
    { name:"Quantity is a multiple of case pack", expr:"quantity % case_pack == 0", sev:"Blocking" },
    { name:"Variant is not discontinued", expr:"variant.status != 'discontinued'", sev:"Blocking" },
    { name:"Discount within rep authority (40%)", expr:"discount_percent <= 40", sev:"Warning" },
  ]},
  { title:"Per grid", rules:[
    { name:"Order meets $2,500 minimum", expr:"subtotal >= 2500", sev:"Blocking" },
    { name:"Maximum 500 lines", expr:"line_count <= 500", sev:"Blocking" },
    { name:"Single currency per order", expr:"distinct(currency) == 1", sev:"Blocking" },
  ]},
];

const GRID_ROWS = [
  { n:1, sku:"BRX-SOFA-3S-LIN",  desc:"Braxton 3-seat sofa, flax linen",   qty:"4",  uom:"EA", unit:"$1,215.00", disc:"0%",  ext:"$4,860.00", avail:"In stock",      ship:"14 Mar", wh:"ATL-01", group:"Ships 14 Mar 2026" },
  { n:2, sku:"HRL-LMP-TBL-BRS",  desc:"Harlow table lamp, brushed brass",  qty:"24", uom:"CS", unit:"$86.00",    disc:"10%", ext:"$1,857.60", avail:"12 backordered", ship:"14 Mar", wh:"ATL-01", group:"Ships 14 Mar 2026", availTone:"warn" },
  { n:3, sku:"ODE-RUG-8X10-IVO", desc:"Odeon rug 8×10, ivory",             qty:"7",  uom:"EA", unit:"$410.00",   disc:"48%", ext:"$1,491.60", avail:"In stock",      ship:"04 Apr", wh:"DAL-02", group:"Ships 04 Apr 2026", error:true },
];

const GRID_TOTALS = [
  { label:"Units", value:"35" },
  { label:"Cases", value:"3" },
  { label:"Subtotal", value:"$8,209.20" },
  { label:"Discount", value:"−$1,131.60" },
  { label:"Freight", value:"$340.00" },
  { label:"Tax", value:"$637.05" },
  { label:"Total", value:"$8,054.65", grand:true },
];

/* Seeded volume for the performance contract: 2,000 lines scroll at 60fps.
   ?rows=200 (or any count) generates realistic lines so the contract can be measured
   rather than asserted. */
const SKU_STEMS = [
  ["BRX-SOFA","Braxton 3-seat sofa","flax linen","EA"],
  ["HRL-LMP","Harlow table lamp","brushed brass","CS"],
  ["ODE-RUG","Odeon rug 8×10","ivory","EA"],
  ["MRD-CHR","Meridian dining chair","oak","EA"],
  ["CLV-TBL","Cleaver console table","walnut","EA"],
  ["ASP-PLW","Aspen pillow 20in","sand","CS"],
  ["NRT-BED","Norton bed frame","charcoal","EA"],
  ["VLE-MIR","Vale wall mirror","antique","EA"],
];
function seedGridRows(n) {
  const rows = [];
  for (let i = 0; i < n; i++) {
    const s = SKU_STEMS[i % SKU_STEMS.length];
    const qty = 2 + (i % 11);
    const unit = 34 + ((i * 37) % 1200);
    const disc = (i % 7) * 5;
    const ext = qty * unit * (1 - disc / 100);
    const money = (v) => "$" + v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    rows.push({
      n: i + 1,
      sku: `${s[0]}-${String(1000 + i).slice(-4)}`,
      desc: `${s[1]}, ${s[2]}`,
      qty: String(qty), uom: s[3],
      unit: money(unit), disc: disc + "%", ext: money(ext),
      avail: i % 9 === 3 ? "12 backordered" : "In stock",
      availTone: i % 9 === 3 ? "warn" : "",
      ship: i % 2 ? "14 Mar" : "04 Apr",
      wh: i % 3 ? "ATL-01" : "DAL-02",
      group: i % 2 ? "Ships 14 Mar 2026" : "Ships 04 Apr 2026",
      error: i === 2,
    });
  }
  /* Keep the deliberate error row's copy meaningful. */
  if (rows[2]) { rows[2].qty = "7"; rows[2].disc = "48%"; }
  return rows;
}

const GRID_GROUPING = [
  { label:"None", sel:false },
  { label:"By product", sel:false },
  { label:"By ship date", sel:true },
  { label:"By warehouse", sel:false },
];

/* Which totals appear in the sticky footer. */
const GRID_TOTALS_CONFIG = [
  { label:"Units", on:true },  { label:"Cases", on:true },
  { label:"Subtotal", on:true },{ label:"Discount", on:true },
  { label:"Freight", on:true }, { label:"Tax", on:true },
  { label:"Total", on:true },   { label:"Weight", on:false },
  { label:"Margin", on:false },
];

const GRID_ROW_ACTIONS = [
  { label:"Duplicate", on:true },
  { label:"Delete", on:true },
  { label:"Split by ship date", on:false },
  { label:"Split by warehouse", on:false },
  { label:"Add comment", on:true },
  { label:"Attach file", on:false },
  { label:"Override price", on:true, note:"Requires a reason code and routes to approval" },
  { label:"Swap variant", on:false },
];

/* Type-ahead entry state: what the rep sees mid-keystroke. */
const GRID_TYPEAHEAD = {
  query: "ODE-",
  results: [
    { sku:"ODE-RUG-9X12-IVO",  desc:"Odeon rug 9×12, ivory",     price:"$610.00", avail:"In stock", selected:true },
    { sku:"ODE-RUG-8X10-CHR",  desc:"Odeon rug 8×10, charcoal",  price:"$410.00", avail:"4 wks",    selected:false },
    { sku:"ODE-PLW-20-IVO",    desc:"Odeon pillow 20in, ivory",  price:"$34.00",  avail:"In stock", selected:false },
  ],
};

/* Phone collapse: which three fields survive. Explicit, not automatic. */
const GRID_PHONE = {
  primaryFields: ["line_description","variant_sku","extended_price"],
  note: "Choose which three fields survive on phone. This is explicit, not automatic.",
  cards: [
    { desc:"Braxton 3-seat sofa, flax linen",  sku:"BRX-SOFA-3S-LIN",  line:"4 EA · $4,860.00" },
    { desc:"Harlow table lamp, brushed brass", sku:"HRL-LMP-TBL-BRS",  line:"24 CS · $1,857.60" },
    { desc:"Odeon rug 8×10, ivory",            sku:"ODE-RUG-8X10-IVO", line:"7 EA · $1,491.60" },
  ],
};

/* Engineering contracts. These are requirements, not design notes — they stay on screen. */
const GRID_CONTRACTS = [
  { label:"Keyboard",
    text:"arrows move cells · Tab next · Enter new row · type-to-search in reference cells · Esc reverts · ⌘K opens the shortcut sheet." },
  { label:"Performance",
    text:"2,000 lines scroll at 60fps. A single-cell edit recalculates in under 300ms and pulses only the affected cells — never a full-grid spinner." },
];

/* Order Line relationships, from the canvas inspector. */
const RELATIONSHIPS = {
  order: [
    { label:"Customer", card:"N : 1" },
    { label:"Quote", card:"1 : 1" },
    { label:"Order Line", card:"1 : N" },
    { label:"Address (ship-to)", card:"N : 1" },
    { label:"Invoice", card:"1 : N" },
    { label:"Shipment", card:"1 : N" },
    { label:"Return", card:"1 : N" },
  ],
  "order-line": [
    { label:"Order", card:"N : 1" },
    { label:"Variant", card:"N : 1" },
  ],
};

/* Entity tab set for v1 — Overview · Attributes · Grid layout · Lifecycle · Permissions.
   One definition, used by both the overview and the grid screen, so they cannot drift.
   Grid layout is only shown for entities that have a line grid.

   DEFERRED TABS — designed, approved, not built in v1. Listed so nobody assumes these
   were never designed:
     Relationships              — relationships are code, not config in v1
     Immutability & corrections — correction policy per attribute
     Numbering                  — document-number sequences and formats
     Layouts                    — record layout per role and channel
     Forms                      — form builder (see /deferred/Form Builder.dc.html)
     Dependencies               — full dependency explorer; v1 ships the list only
*/
const ENTITY_TABS = [
  { key:"overview",    label:"Overview" },
  { key:"attributes",  label:"Attributes" },
  { key:"grid",        label:"Grid layout", onlyWithGrid:true },
  { key:"lifecycle",   label:"Lifecycle",   deferred:"lifecycle designer" },
  { key:"permissions", label:"Permissions", deferred:"entity permissions" },
];

const ENTITY_DEFERRED_TABS = [
  "Relationships", "Immutability & corrections", "Numbering", "Layouts", "Forms", "Dependencies",
];

/* Entities that own a line grid. */
const ENTITIES_WITH_GRID = ["order-line"];

const ENTITY_BLURB = {
  order: "The commercial transaction record. Hub of the model — most surfaces read from or write to it.",
  "order-line": "One line of an order: a variant, a quantity, and the price agreed at capture.",
};
