/* brief-model.js — pure logic for the quick intake form: validation,
 * brief assembly, YAML output. No DOM access — Node-testable:
 *   node .github/smoke-test.mjs
 *
 * Quick intake profile: only company name, description and e-mail are
 * required; everything else is optional. The emitted YAML is a partial
 * brief (meta.intake: "quick") — missing sections default to AI
 * generation and get completed during onboarding. The full canonical
 * data model lives in docs/brief-template.yaml.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BriefModel = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var LIMITS = {
    company_name: [2, 60],
    description: [100, 2000],   // 200+ recommended, 100 = hard minimum
    industry: [0, 60],
    phone: [0, 20],
    address: [0, 160],
    notes: [0, 1000]
  };
  var MAX_LINKS = 10;

  function len(s) { return String(s || "").trim().length; }
  function inRange(s, key) {
    var l = len(s), lim = LIMITS[key];
    return l >= lim[0] && l <= lim[1];
  }
  function isHex(s) { return /^#[0-9a-fA-F]{6}$/.test(s || ""); }
  function isEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s || ""); }
  function isHttpsUrl(s) { return /^https:\/\/[^\s]+\.[^\s]{2,}/.test(s || ""); }

  function slugify(s) {
    return String(s || "").toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
  }

  /* WCAG relative luminance contrast vs white — for the live color hint */
  function contrastVsWhite(hex) {
    var c = hex.slice(1), lin = [];
    for (var i = 0; i < 3; i++) {
      var v = parseInt(c.substr(i * 2, 2), 16) / 255;
      lin.push(v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    }
    return 1.05 / (0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2] + 0.05);
  }

  /* ---- validation: returns [{field, msg}] — field maps to an input id ---- */
  function validate(d) {
    var e = [];
    function bad(field, msg) { e.push({ field: field, msg: msg }); }

    if (!inRange(d.company_name, "company_name"))
      bad("company_name", "Vyplňte název — 2 až 60 znaků.");
    if (len(d.description) < LIMITS.description[0])
      bad("description", "Napište prosím aspoň " + LIMITS.description[0] + " znaků — z tohoto textu vzniká celý web.");
    else if (len(d.description) > LIMITS.description[1])
      bad("description", "Maximum je " + LIMITS.description[1] + " znaků.");
    if (!isEmail(d.email))
      bad("email", "Zadejte platný e-mail — bez něj vám nemáme kam poslat náhled.");
    if (d.color_primary && !isHex(d.color_primary))
      bad("color_primary", "Barva má být hex ve tvaru #RRGGBB — nebo pole nechte prázdné.");
    if (d.links.length > MAX_LINKS)
      bad("links", "Maximálně " + MAX_LINKS + " odkazů.");
    d.links.forEach(function (u) {
      if (!isHttpsUrl(u)) bad("links", "Tohle nevypadá jako odkaz: „" + u + "“ — každý řádek musí začínat https://");
    });
    if (!inRange(d.industry, "industry")) bad("industry", "Maximálně 60 znaků.");
    if (!inRange(d.notes, "notes")) bad("notes", "Maximálně 1000 znaků.");
    if (d.consent !== true)
      bad("consent", "Bez souhlasu nemůžeme zadání zpracovat.");

    /* keep only the first error per field — inline UI shows one message */
    var seen = {};
    return e.filter(function (x) {
      if (seen[x.field]) return false;
      seen[x.field] = true; return true;
    });
  }

  /* ---- YAML emitter (small, deterministic, quotes every string) ---- */
  function yStr(s) {
    s = String(s);
    if (s === "") return '""';
    return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n") + '"';
  }
  function yVal(v) {
    if (typeof v === "string") return yStr(v);
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    return '""';
  }
  function toYaml(obj, ind) {
    ind = ind || 0;
    var pad = new Array(ind + 1).join("  "), out = [];
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (Array.isArray(v)) {
        if (v.length === 0) { out.push(pad + k + ": []"); return; }
        out.push(pad + k + ":");
        v.forEach(function (it) {
          if (typeof it === "object" && it !== null) {
            Object.keys(it).forEach(function (ik, idx) {
              out.push((idx === 0 ? pad + "  - " : pad + "    ") + ik + ": " + yVal(it[ik]));
            });
          } else out.push(pad + "  - " + yVal(it));
        });
      } else if (typeof v === "object" && v !== null) {
        out.push(pad + k + ":");
        out.push(toYaml(v, ind + 1));
      } else out.push(pad + k + ": " + yVal(v));
    });
    return out.join("\n");
  }

  /* ---- assemble the quick-profile brief ---- */
  function buildBrief(d, today) {
    return {
      meta: {
        schema_version: 1,
        intake: "quick",
        brief_id: slugify(d.company_name),
        created: today
      },
      identity: {
        company_name: d.company_name,
        industry: d.industry || "",
        description: d.description,
        tone: d.tone || "professional",
        language: "cs"
      },
      sections: {
        hero: { mode: "generate", cta_target: "contact", hints: "" },
        services: { mode: "generate", generate_count: 4, hints: "" },
        about: { enabled: true, mode: "generate", hints: "" },
        gallery: { enabled: false },
        references: { enabled: false, items: [] },
        pricing: { enabled: false, items: [] },
        faq: { enabled: true, mode: "generate", generate_count: 5, hints: "" },
        contact: {
          address: d.address || "",
          phone: d.phone || "",
          email: d.email,
          opening_hours: [],
          map_query: "",
          form: true
        }
      },
      visual: {
        color_primary: d.color_primary || "",   // empty = AI picks per manifest
        color_secondary: "",
        font_pair: "",                          // empty = AI picks per manifest
        style_references: [],
        style_keywords: []
      },
      assets: { logo: "", photos: [], fallback: "stock" },
      seo: {
        title: "", description: "", keywords: [],
        locality: { city: "", region: "", country: "CZ" }
      },
      tech: {
        domain: "",
        preview_subdomain: "",
        contact_form: { recipient_email: d.email, provider: "web3forms", access_key: "" },
        analytics: { enabled: false, provider: "umami", site_id: "" },
        cookie_banner: "auto"
      },
      intake: {
        profile: "quick",
        links: d.links,
        notes: d.notes || ""
      }
    };
  }

  return {
    LIMITS: LIMITS, MAX_LINKS: MAX_LINKS,
    slugify: slugify, validate: validate, toYaml: toYaml, buildBrief: buildBrief,
    contrastVsWhite: contrastVsWhite, isHex: isHex, isEmail: isEmail
  };
});
