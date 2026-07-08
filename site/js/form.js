/* form.js — DOM glue for the quick intake form: inline validation,
 * live counter, color sync, submit (Web3Forms or download+mailto fallback).
 */
(function () {
  "use strict";
  var M = window.BriefModel;

  /* ---- config ---- */
  var WEB3FORMS_KEY = "";                       // set to enable direct submit
  var RECIPIENT_EMAIL = "hanacekv@gmail.com";   // where briefs go

  var $ = function (id) { return document.getElementById(id); };
  var val = function (id) { return ($(id) ? $(id).value : "").trim(); };

  /* ---- inline errors ---- */
  var FIELDS = ["company_name", "description", "email", "color_primary", "links", "industry", "notes", "consent"];

  function setError(field, msg) {
    var box = $("err-" + field), input = $(field);
    if (box) box.textContent = msg || "";
    if (input) {
      input.classList.toggle("invalid", !!msg);
      if (msg) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
  }
  function clearErrors() { FIELDS.forEach(function (f) { setError(f, ""); }); }

  function gather() {
    return {
      company_name: val("company_name"),
      description: val("description"),
      email: val("email"),
      industry: val("industry"),
      tone: val("tone"),
      color_primary: val("color_primary"),
      phone: val("phone"),
      address: val("address"),
      links: val("links") ? val("links").split("\n").map(function (s) { return s.trim(); }).filter(Boolean) : [],
      notes: val("notes"),
      consent: $("consent").checked
    };
  }

  function validateField(field) {
    var errors = M.validate(gather());
    var mine = errors.find(function (e) { return e.field === field; });
    setError(field, mine ? mine.msg : "");
    return !mine;
  }

  /* validate on blur; once a field has an error, re-check live while typing */
  ["company_name", "description", "email", "color_primary", "links"].forEach(function (f) {
    var el = $(f);
    el.addEventListener("blur", function () { if (el.value.trim()) validateField(f); });
    el.addEventListener("input", function () {
      if (el.classList.contains("invalid")) validateField(f);
    });
  });
  $("consent").addEventListener("change", function () { validateField("consent"); });

  /* ---- live counter for description ---- */
  var MIN_D = M.LIMITS.description[0], MAX_D = M.LIMITS.description[1];
  function refreshCounter() {
    var n = val("description").length, c = $("counter-description");
    c.textContent = n + " / " + MAX_D + " znaků" + (n < 200 ? " · doporučujeme aspoň 200" : "");
    c.classList.toggle("bad", n > 0 && n < MIN_D);
  }
  $("description").addEventListener("input", refreshCounter);
  refreshCounter();

  /* ---- color picker sync + contrast hint in placeholder tone ---- */
  $("color_picker").addEventListener("input", function () {
    $("color_primary").value = $("color_picker").value;
    validateField("color_primary");
  });
  $("color_primary").addEventListener("input", function () {
    if (M.isHex(val("color_primary"))) $("color_picker").value = val("color_primary");
  });

  /* ---- submit ---- */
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
    clearErrors();
    errors.forEach(function (e) { setError(e.field, e.msg); });
    if (errors.length) {
      var first = $(errors[0].field);
      if (first) {
        var more = first.closest("details");
        if (more) more.open = true;
        first.focus();
        first.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }

    var today = new Date().toISOString().slice(0, 10);
    var brief = M.buildBrief(data, today);
    var yaml = "# WebFactory quick intake brief — generated " + today + "\n" +
      "# Fields not asked in the quick form default to AI generation;\n" +
      "# the full data model is docs/brief-template.yaml in the webfactory repo.\n" +
      M.toYaml(brief) + "\n";
    var fname = "brief-" + brief.meta.brief_id + ".yaml";

    var btn = $("submit_btn");
    btn.disabled = true; btn.textContent = "Odesílám…";

    function done(sent) {
      $("brief-form").hidden = true;
      var r = $("result"); r.hidden = false;
      $("yaml_preview").textContent = yaml;
      if (sent) {
        $("result_text").textContent = "Díky! Zadání pro „" + brief.identity.company_name +
          "“ dorazilo. Náhled pošleme na " + data.email + " do 2 pracovních dnů. Kopii zadání si můžete stáhnout níže.";
      } else {
        $("result_title").textContent = "Zadání připraveno";
        $("result_text").textContent = "Stáhněte si soubor a pošlete nám ho e-mailem — nebo použijte tlačítko níže.";
        var m = $("mailto_link");
        m.hidden = false;
        m.href = "mailto:" + RECIPIENT_EMAIL +
          "?subject=" + encodeURIComponent("Zadání webu: " + brief.identity.company_name) +
          "&body=" + encodeURIComponent("Dobrý den,\nv příloze posílám zadání webu (soubor " + fname + " stažený z WebFactory).\n");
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
          email: data.email,
          message: yaml
        })
      }).then(function (r) { return r.json(); })
        .then(function (r) { done(!!r.success); })
        .catch(function () { done(false); })
        .finally(function () { btn.disabled = false; btn.textContent = "Chci náhled zdarma"; });
    } else {
      done(false);
      btn.disabled = false; btn.textContent = "Chci náhled zdarma";
    }
  });
})();
