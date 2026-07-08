// Smoke test: brief-model builds a valid, parseable YAML brief from sample data.
// Runs in CI (and locally: node .github/smoke-test.mjs)
import { createRequire } from "node:module";
import assert from "node:assert";
const require = createRequire(import.meta.url);
const M = require("../site/js/brief-model.js");

const sample = {
  identity: {
    company_name: "Vinařství Kamenný vrch",
    industry: "vinařství",
    description: "x".repeat(300),
    tone: "friendly",
    language: "cs"
  },
  sections: {
    hero: { mode: "provided", headline: "Víno z vápencových svahů", subheadline: "", cta_label: "Rezervovat", cta_target: "contact", hints: "" },
    services: {
      mode: "provided", title: "",
      items: [
        { name: "Prodej vína", description: "Prodej lahvových vín přímo ze dvora.", price_note: "" },
        { name: "Degustace", description: "Řízená ochutnávka v historickém sklepě.", price_note: "od 450 Kč" },
        { name: "Prohlídky", description: "Komentované procházky vinicemi s výkladem.", price_note: "" }
      ],
      generate_count: 4, hints: ""
    },
    about: { enabled: true, mode: "generate", text: "", photo: "", hints: "tři generace" },
    gallery: { enabled: false, title: "" },
    references: { enabled: false, items: [] },
    pricing: { enabled: false, mode: "provided", title: "", items: [], disclaimer: "", hints: "" },
    faq: { enabled: true, mode: "generate", items: [], generate_count: 5, hints: "" },
    contact: {
      address: "Vinařská 142, 692 01 Mikulov", phone: "+420 605 123 456",
      email: "info@example.cz", opening_hours: ["Po–Pá 13:00–18:00"], map_query: "", form: true
    }
  },
  visual: { color_primary: "#5E1B33", color_secondary: "", font_pair: "playfair-inter", style_references: [], style_keywords: ["elegantní"] },
  assets: { logo: "", photos: [{ id: "photo-1", src: "https://example.com/a.jpg", alt: "Vinice na svahu Pálavy", usage: "hero" }], fallback: "stock" },
  seo: {
    title: "Vinařství Kamenný vrch — víno z Mikulova",
    description: "Rodinné vinařství na svazích Pálavy. Degustace, prodej ze dvora." ,
    keywords: ["vinařství Mikulov"], locality: { city: "Mikulov", region: "", country: "CZ" }
  },
  tech: {
    domain: "vinarstvi-kamennyvrch.cz", preview_subdomain: "",
    contact_form: { recipient_email: "info@example.cz", provider: "web3forms", access_key: "" },
    analytics: { enabled: false, provider: "umami", site_id: "" }, cookie_banner: "auto"
  },
  consent: true
};

// 1) validation passes on good data
const errors = M.validate(sample);
assert.deepStrictEqual(errors, [], "expected no validation errors, got: " + JSON.stringify(errors));

// 2) validation catches bad data
const bad = structuredClone(sample);
bad.identity.description = "krátký";
bad.visual.color_primary = "red";
bad.consent = false;
assert.ok(M.validate(bad).length >= 3, "expected errors for bad data");

// 3) YAML output parses (js-yaml dev dependency in CI only)
const brief = M.buildBrief(sample, "2026-07-08");
const yamlText = M.toYaml(brief);
assert.ok(brief.meta.brief_id === "vinarstvi-kamenny-vrch", "slug: " + brief.meta.brief_id);

let parsed;
try {
  const yaml = await import("js-yaml");
  parsed = yaml.load(yamlText);
} catch {
  const { execSync } = await import("node:child_process");
  execSync("npm install --no-save js-yaml@4", { stdio: "inherit" });
  const yaml = await import("js-yaml");
  parsed = yaml.load(yamlText);
}
assert.strictEqual(parsed.meta.schema_version, 1);
assert.strictEqual(parsed.identity.company_name, sample.identity.company_name);
assert.strictEqual(parsed.sections.services.items.length, 3);
assert.strictEqual(parsed.sections.contact.opening_hours[0], "Po–Pá 13:00–18:00");
assert.strictEqual(parsed.visual.color_primary, "#5E1B33");

console.log("smoke test OK — YAML parses, validation works, slug =", brief.meta.brief_id);
