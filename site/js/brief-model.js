/* brief-model.js — pure functions: brief building, validation, YAML output.
 * No DOM access here, so the module is testable in Node:
 *   node -e "const m=require('./brief-model.js'); ..."
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BriefModel = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SCHEMA_VERSION = 1;

  var LIMITS = {
    company_name: [2, 60], industry: [2, 60], description: [200, 2000],
    headline: [10, 70], subheadline: [0, 140], cta_label: [2, 30],
    svc_name: [2, 40], svc_desc: [20, 260], about_text: [200, 1200],
    quote: [20, 300], author: [2, 60],
    price_name: [2, 50], price: [1, 20],
    question: [10, 120], answer: [20, 500],
    address: [10, 160], seo_title: [15, 60], seo_desc: [50, 155],
    alt: [5, 140], hints: [0, 300]
  };

  var FONT_PAIRS = ["inter", "playfair-inter", "fraunces-worksans", "montserrat-opensans", "spacegrotesk-inter"];
  var TONES = ["professional", "friendly", "luxury", "playful", "technical"];
  var LANGS = ["cs", "sk", "en", "de"];

  function slugify(s) {
    return String(s || "").toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
  }

  function len(s) { return String(s || "").trim().length; }

  function inRange(s, key) {
    var l = len(s), lim = LIMITS[key];
    return l >= lim[0] && l <= lim[1];
  }

  function isHex(s) { return /^#[0-9a-fA-F]{6}$/.test(s || ""); }
  function isEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s || ""); }
  function isFqdn(s) { return /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/.test(s || ""); }
  function isUrl(s) { return /^https:\/\/[^\s]+$/.test(s || ""); }

  /* WCAG relative luminance contrast of hex color vs white */
  function contrastVsWhite(hex) {
    var c = hex.slice(1), lin = [];
    for (var i = 0; i < 3; i++) {
      var v = parseInt(c.substr(i * 2, 2), 16) / 255;
      lin.push(v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    }
    var L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return 1.05 / (L + 0.05);
  }

  /* ---- validation: data = plain object gathered from the form ---- */
  function validate(d) {
    var e = [];
    function req(cond, msg) { if (!cond) e.push(msg); }

    req(inRange(d.identity.company_name, "company_name"), "Název firmy: 2–60 znaků.");
    req(inRange(d.identity.industry, "industry"), "Obor podnikání: 2–60 znaků.");
    req(inRange(d.identity.description, "description"), "Popis firmy: 200–2000 znaků — z něj AI píše texty, čím víc, tím líp.");
    req(TONES.indexOf(d.identity.tone) >= 0, "Vyber tón komunikace.");
    req(LANGS.indexOf(d.identity.language) >= 0, "Vyber jazyk webu.");

    var s = d.sections;
    if (s.hero.mode === "provided") {
      req(inRange(s.hero.headline, "headline"), "Hlavní titulek: 10–70 znaků.");
      req(inRange(s.hero.cta_label, "cta_label"), "Text tlačítka: 2–30 znaků.");
      req(len(s.hero.subheadline) <= 140, "Podtitulek: max 140 znaků.");
    }
    if (s.services.mode === "provided") {
      req(s.services.items.length >= 3 && s.services.items.length <= 6, "Služby: 3–6 položek.");
      s.services.items.forEach(function (it, i) {
        req(inRange(it.name, "svc_name"), "Služba " + (i + 1) + ": název 2–40 znaků.");
        req(inRange(it.description, "svc_desc"), "Služba " + (i + 1) + ": popis 20–260 znaků.");
      });
    } else {
      req(s.services.generate_count >= 3 && s.services.generate_count <= 6, "Počet generovaných služeb: 3–6.");
    }
    if (s.about.enabled && s.about.mode === "provided")
      req(inRange(s.about.text, "about_text"), "O nás: 200–1200 znaků (nebo nech text vygenerovat).");
    if (s.references.enabled) {
      req(s.references.items.length >= 2 && s.references.items.length <= 6, "Reference: 2–6 položek.");
      s.references.items.forEach(function (it, i) {
        req(inRange(it.quote, "quote"), "Reference " + (i + 1) + ": citace 20–300 znaků.");
        req(inRange(it.author, "author"), "Reference " + (i + 1) + ": jméno 2–60 znaků.");
      });
    }
    if (s.pricing.enabled) {
      req(s.pricing.items.length >= 1 && s.pricing.items.length <= 8, "Ceník: 1–8 položek.");
      var featured = 0;
      s.pricing.items.forEach(function (it, i) {
        req(inRange(it.name, "price_name"), "Ceník " + (i + 1) + ": název 2–50 znaků.");
        req(inRange(it.price, "price"), "Ceník " + (i + 1) + ": cena 1–20 znaků.");
        if (it.featured) featured++;
      });
      req(featured <= 1, "Ceník: zvýrazněná může být max 1 položka.");
    }
    if (s.faq.enabled && s.faq.mode === "provided") {
      req(s.faq.items.length >= 3 && s.faq.items.length <= 10, "FAQ: 3–10 otázek.");
      s.faq.items.forEach(function (it, i) {
        req(inRange(it.question, "question"), "FAQ " + (i + 1) + ": otázka 10–120 znaků.");
        req(inRange(it.answer, "answer"), "FAQ " + (i + 1) + ": odpověď 20–500 znaků.");
      });
    }
    req(inRange(s.contact.address, "address"), "Adresa: 10–160 znaků.");
    req(isEmail(s.contact.email), "Zadej platný kontaktní e-mail.");
    req(s.contact.opening_hours.length <= 7, "Otevírací doba: max 7 řádků.");

    req(isHex(d.visual.color_primary), "Hlavní barva: hex ve tvaru #RRGGBB.");
    /* Contrast is handled at build time (text color is derived automatically),
       so no hard error here — the form only shows a live hint, see form.js. */
    if (d.visual.color_secondary) req(isHex(d.visual.color_secondary), "Vedlejší barva: hex ve tvaru #RRGGBB.");
    req(FONT_PAIRS.indexOf(d.visual.font_pair) >= 0, "Vyber písmo.");
    req(d.visual.style_references.length <= 3, "Referenční weby: max 3.");
    d.visual.style_references.forEach(function (u) { req(isUrl(u), "Referenční web musí být https adresa: " + u); });
    req(d.visual.style_keywords.length <= 5, "Klíčová slova stylu: max 5.");

    if (d.assets.logo) req(isUrl(d.assets.logo), "Logo musí být https adresa.");
    req(d.assets.photos.length <= 20, "Fotky: max 20.");
    d.assets.photos.forEach(function (p, i) {
      req(isUrl(p.src), "Fotka " + (i + 1) + ": musí být https adresa.");
      req(inRange(p.alt, "alt"), "Fotka " + (i + 1) + ": popis (alt) 5–140 znaků.");
    });
    if (s.gallery.enabled) {
      var gal = d.assets.photos.filter(function (p) { return p.usage === "gallery"; }).length;
      req(gal >= 4 || d.assets.fallback !== "none",
        "Galerie: dodej aspoň 4 fotky s použitím „galerie“, nebo povol doplnění fotek (stock/AI).");
    }

    req(inRange(d.seo.title, "seo_title"), "SEO titulek: 15–60 znaků.");
    req(inRange(d.seo.description, "seo_desc"), "SEO popis: 50–155 znaků.");
    req(d.seo.keywords.length <= 8, "Klíčová slova: max 8.");
    req(len(d.seo.locality.city) >= 2, "Zadej město.");
    req(isFqdn(d.tech.domain), "Doména: např. mojefirma.cz (bez https a lomítek).");
    if (s.contact.form) req(isEmail(d.tech.contact_form.recipient_email), "E-mail pro zprávy z formuláře musí být platný.");
    req(d.consent === true, "Potvrď prosím souhlas se zpracováním údajů.");

    return e;
  }

  /* ---- YAML emitter (small, deterministic, quotes everything stringy) ---- */
  function yStr(s) {
    s = String(s);
    if (s === "") return '""';
    return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n") + '"';
  }
  function yVal(v, ind) {
    if (typeof v === "string") return yStr(v);
    if (typeof v === "number" || typeof v === "boolean") return String(v);
    if (v === null || v === undefined) return '""';
    return null; /* objects/arrays handled by toYaml */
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
            var keys = Object.keys(it);
            keys.forEach(function (ik, idx) {
              var prefix = idx === 0 ? pad + "  - " : pad + "    ";
              out.push(prefix + ik + ": " + yVal(it[ik]));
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

  /* ---- assemble final brief object in template order ---- */
  function buildBrief(d, today) {
    var s = d.sections;
    return {
      meta: {
        schema_version: SCHEMA_VERSION,
        brief_id: slugify(d.identity.company_name),
        created: today
      },
      identity: d.identity,
      sections: {
        hero: s.hero,
        services: s.services,
        about: s.about,
        gallery: {
          enabled: s.gallery.enabled,
          title: s.gallery.title,
          images: d.assets.photos.filter(function (p) { return p.usage === "gallery"; })
            .map(function (p) { return p.id; })
        },
        references: { enabled: s.references.enabled, items: s.references.items },
        pricing: s.pricing,
        faq: s.faq,
        contact: s.contact
      },
      visual: d.visual,
      assets: d.assets,
      seo: d.seo,
      tech: d.tech
    };
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION, LIMITS: LIMITS, FONT_PAIRS: FONT_PAIRS,
    TONES: TONES, LANGS: LANGS,
    slugify: slugify, validate: validate, toYaml: toYaml, buildBrief: buildBrief,
    contrastVsWhite: contrastVsWhite, isHex: isHex, isEmail: isEmail, isFqdn: isFqdn
  };
});
