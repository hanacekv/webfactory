/* form.js — DOM glue: dynamic rows, live counters, conditional blocks,
 * gathering data, validation display, submit (Web3Forms or download+mailto).
 */
(function () {
  "use strict";
  var M = window.BriefModel;

  /* ---- config ---- */
  var WEB3FORMS_KEY = "";                       // set to enable direct submit
  var RECIPIENT_EMAIL = "hanacekv@gmail.com";   // where briefs go

  var $ = function (id) { return document.getElementById(id); };
  var val = function (id) { return ($(id) ? $(id).value : "").trim(); };
  var radio = function (name) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : "";
  };

  /* ---- dynamic item rows ---- */
  var ROWS = {
    services: {
      min: 3, max: 6, fields: [
        ["name", "Název služby", "text", 40],
        ["description", "Popis (1–3 věty)", "textarea", 260],
        ["price_note", "Cena — nepovinné (např. od 450 Kč)", "text", 40]
      ]
    },
    references: {
      min: 2, max: 6, fields: [
        ["quote", "Co zákazník řekl", "textarea", 300],
        ["author", "Jméno", "text", 60],
        ["company", "Firma / město — nepovinné", "text", 60]
      ]
    },
    pricing: {
      min: 1, max: 8, fields: [
        ["name", "Název položky", "text", 50],
        ["price", "Cena (např. 450 Kč)", "text", 20],
        ["unit", "Jednotka — nepovinné (např. / osoba)", "text", 30],
        ["description", "Popis — nepovinné", "text", 200],
        ["featured", "Zvýraznit", "checkbox", 0]
      ]
    },
    faq: {
      min: 3, max: 10, fields: [
        ["question", "Otázka", "text", 120],
        ["answer", "Odpověď", "textarea", 500]
      ]
    },
    photos: {
      min: 0, max: 20, fields: [
        ["src", "https:// odkaz na fotku", "url", 500],
        ["alt", "Co je na fotce (jedna věta)", "text", 140],
        ["usage", "Použití", "select:hero=úvodní fotka,about=o nás,gallery=galerie,og=náhled při sdílení", 0]
      ]
    }
  };

  function addRow(kind) {
    var cfg = ROWS[kind], box = $(kind + "_items");
    if (box.children.length >= cfg.max) return;
    var row = document.createElement("div");
    row.className = "item";
    cfg.fields.forEach(function (f) {
      var wrap = document.createElement("label");
      var el;
      if (f[2] === "textarea") { el = document.createElement("textarea"); el.rows = 2; }
      else if (f[2] === "checkbox") { el = document.createElement("input"); el.type = "checkbox"; wrap.className = "check"; }
      else if (f[2].indexOf("select:") === 0) {
        el = document.createElement("select");
        f[2].slice(7).split(",").forEach(function (opt) {
          var kv = opt.split("="), o = document.createElement("option");
          o.value = kv[0]; o.textContent = kv[1]; el.appendChild(o);
        });
      } else { el = document.createElement("input"); el.type = f[2]; }
      if (f[3]) el.maxLength = f[3];
      el.dataset.field = f[0];
      if (f[2] === "checkbox") { wrap.appendChild(el); wrap.appendChild(document.createTextNode(" " + f[1])); }
      else { wrap.appendChild(document.createTextNode(f[1])); wrap.appendChild(el); }
      row.appendChild(wrap);
    });
    var del = document.createElement("button");
    del.type = "button"; del.className = "del"; del.textContent = "×";
    del.title = "odebrat";
    del.onclick = function () { if (box.children.length > cfg.min) row.remove(); };
    row.appendChild(del);
    box.appendChild(row);
  }

  function rows(kind) {
    return Array.prototype.map.call($(kind + "_items").children, function (row) {
      var o = {};
      row.querySelectorAll("[data-field]").forEach(function (el) {
        o[el.dataset.field] = el.type === "checkbox" ? el.checked : el.value.trim();
      });
      return o;
    });
  }

  document.querySelectorAll("[data-add]").forEach(function (btn) {
    btn.addEventListener("click", function () { addRow(btn.dataset.add); });
  });
  for (var i = 0; i < 3; i++) addRow("services");
  addRow("references"); addRow("references");
  addRow("pricing"); addRow("faq"); addRow("faq"); addRow("faq");
  addRow("photos");

  /* ---- conditional visibility ---- */
  function refreshConditions() {
    document.querySelectorAll("[data-when]").forEach(function (el) {
      var kv = el.dataset.when.split("=");
      el.hidden = radio(kv[0]) !== kv[1];
    });
    document.querySelectorAll("[data-show]").forEach(function (el) {
      el.hidden = !$(el.dataset.show).checked;
    });
  }
  document.addEventListener("change", refreshConditions);
  refreshConditions();

  /* ---- live counters + color sync + contrast hint ---- */
  function refreshCounters() {
    document.querySelectorAll(".counter").forEach(function (c) {
      var el = $(c.dataset.for), n = el.value.trim().length;
      var min = +c.dataset.min, max = +c.dataset.max;
      c.textContent = n + " / " + min + "–" + max;
      c.classList.toggle("bad", n > 0 && (n < min || n > max));
    });
  }
  document.addEventListener("input", refreshCounters);
  refreshCounters();

  function bindColor(picker, text) {
    $(picker).addEventListener("input", function () { $(text).value = $(picker).value; hintContrast(); });
    $(text).addEventListener("input", function () {
      if (M.isHex($(text).value)) $(picker).value = $(text).value;
      hintContrast();
    });
  }
  function hintContrast() {
    var h = $("color_primary").value, out = $("contrast_hint");
    if (!M.isHex(h)) { out.textContent = ""; return; }
    var cw = M.contrastVsWhite(h);
    out.textContent = cw >= 4.5 ? "Na barvě bude bílý text." : "Na barvě bude tmavý text (barva je světlá).";
  }
  bindColor("color_primary_picker", "color_primary");
  bindColor("color_secondary_picker", "color_secondary");
  hintContrast();

  /* ---- gather all data ---- */
  function csv(id, limit) {
    return val(id) ? val(id).split(",").map(function (s) { return s.trim(); })
      .filter(Boolean).slice(0, limit) : [];
  }

  function gather() {
    var photos = rows("photos").filter(function (p) { return p.src; });
    photos.forEach(function (p, i) { p.id = "photo-" + (i + 1); });
    return {
      identity: {
        company_name: val("company_name"), industry: val("industry"),
        description: val("description"), tone: val("tone"), language: val("language")
      },
      sections: {
        hero: {
          mode: radio("hero_mode"), headline: val("hero_headline"),
          subheadline: val("hero_subheadline"), cta_label: val("hero_cta_label"),
          cta_target: val("hero_cta_target"), hints: val("hero_hints")
        },
        services: {
          mode: radio("services_mode"), title: "",
          items: radio("services_mode") === "provided" ? rows("services") : [],
          generate_count: +val("services_generate_count") || 4,
          hints: val("services_hints")
        },
        about: {
          enabled: $("about_enabled").checked, mode: radio("about_mode"),
          text: val("about_text"), photo: "", hints: val("about_hints")
        },
        gallery: { enabled: $("gallery_enabled").checked, title: val("gallery_title") },
        references: {
          enabled: $("references_enabled").checked,
          items: $("references_enabled").checked ? rows("references") : []
        },
        pricing: {
          enabled: $("pricing_enabled").checked, mode: "provided", title: "",
          items: $("pricing_enabled").checked ? rows("pricing") : [],
          disclaimer: val("pricing_disclaimer"), hints: ""
        },
        faq: {
          enabled: $("faq_enabled").checked, mode: radio("faq_mode"),
          items: $("faq_enabled").checked && radio("faq_mode") === "provided" ? rows("faq") : [],
          generate_count: +val("faq_generate_count") || 5, hints: val("faq_hints")
        },
        contact: {
          address: val("contact_address"), phone: val("contact_phone"),
          email: val("contact_email"),
          opening_hours: val("contact_hours") ? val("contact_hours").split("\n").map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 7) : [],
          map_query: val("contact_map"), form: $("contact_form_enabled").checked
        }
      },
      visual: {
        color_primary: val("color_primary"), color_secondary: val("color_secondary"),
        font_pair: val("font_pair"),
        style_references: csv("style_references", 3),
        style_keywords: csv("style_keywords", 5)
      },
      assets: { logo: val("logo_url"), photos: photos, fallback: val("assets_fallback") },
      seo: {
        title: val("seo_title"), description: val("seo_description"),
        keywords: csv("seo_keywords", 8),
        locality: { city: val("seo_city"), region: val("seo_region"), country: val("seo_country") }
      },
      tech: {
        domain: val("domain").replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
        preview_subdomain: "",
        contact_form: {
          recipient_email: $("contact_form_enabled").checked ? (val("form_recipient") || val("contact_email")) : "",
          provider: "web3forms", access_key: ""
        },
        analytics: { enabled: $("analytics_enabled").checked, provider: "umami", site_id: "" },
        cookie_banner: "auto"
      },
      consent: $("consent").checked
    };
  }

  /* ---- submit ---- */
  function showErrors(list) {
    var box = $("errors");
    box.hidden = list.length === 0;
    box.innerHTML = "";
    list.forEach(function (msg) {
      var p = document.createElement("p"); p.textContent = "• " + msg; box.appendChild(p);
    });
    if (list.length) box.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function download(name, text) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/yaml" }));
    a.download = name; a.click(); URL.revokeObjectURL(a.href);
  }

  $("brief-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (val("website")) return; /* honeypot */
    var data = gather();
    var errors = M.validate(data);
    showErrors(errors);
    if (errors.length) return;

    var today = new Date().toISOString().slice(0, 10);
    var brief = M.buildBrief(data, today);
    var yaml = "# WebFactory client brief — generated " + today + "\n" + M.toYaml(brief) + "\n";
    var fname = "brief-" + brief.meta.brief_id + ".yaml";

    var btn = $("submit_btn");
    btn.disabled = true; btn.textContent = "Odesílám…";

    function done(sent) {
      document.getElementById("brief-form").hidden = true;
      var r = $("result"); r.hidden = false;
      $("yaml_preview").textContent = yaml;
      if (sent) {
        $("result_text").textContent = "Díky! Zadání pro „" + brief.identity.company_name +
          "“ dorazilo. Ozveme se do 2 pracovních dnů. Kopii zadání si můžete stáhnout níže.";
      } else {
        $("result_title").textContent = "Zadání připraveno";
        $("result_text").textContent = "Stáhněte si soubor a pošlete nám ho e-mailem — nebo použijte tlačítko níže.";
        var m = $("mailto_link");
        m.hidden = false;
        m.href = "mailto:" + RECIPIENT_EMAIL +
          "?subject=" + encodeURIComponent("Zadání webu: " + brief.identity.company_name) +
          "&body=" + encodeURIComponent("Dobrý den,\nv příloze posílám zadání webu (soubor " + fname + " stažený z webfactory).\n");
      }
      $("download_btn").onclick = function () { download(fname, yaml); };
      r.scrollIntoView({ behavior: "smooth" });
    }

    if (WEB3FORMS_KEY) {
      fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: WEB3FORMS_KEY,
          subject: "WebFactory brief: " + brief.identity.company_name,
          from_name: "WebFactory formulář",
          email: brief.sections.contact.email,
          message: yaml
        })
      }).then(function (r) { return r.json(); })
        .then(function (r) { done(!!r.success); if (!r.success) throw 0; })
        .catch(function () { done(false); })
        .finally(function () { btn.disabled = false; btn.textContent = "Odeslat zadání"; });
    } else {
      done(false);
      btn.disabled = false; btn.textContent = "Odeslat zadání";
    }
  });
})();
