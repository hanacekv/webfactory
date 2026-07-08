// Smoke test for the quick intake model: validation, YAML output, defaults.
// Run: node .github/smoke-test.mjs
import { createRequire } from "node:module";
import assert from "node:assert";
const require = createRequire(import.meta.url);
const M = require("../site/js/brief-model.js");

const good = {
  company_name: "Vinařství Kamenný vrch",
  description: "Rodinné vinařství z Mikulova hospodařící na vápencových svazích Pálavy. " +
    "Specializujeme se na bílé odrůdy vyráběné šetrně, pořádáme degustace v historickém sklepě " +
    "a většinu produkce prodáme ze dvora stálým zákazníkům.",
  email: "info@example.cz",
  industry: "vinařství",
  tone: "",
  color_primary: "#5E1B33",
  phone: "+420 605 123 456",
  address: "",
  links: ["https://www.sonberk.cz", "https://drive.google.com/drive/folders/abc"],
  notes: "Web potřebujeme do konce měsíce.",
  consent: true
};

// 1) good data → no errors
assert.deepStrictEqual(M.validate(good), [], "expected no validation errors");

// 2) bad data → field-keyed errors
const bad = structuredClone(good);
bad.company_name = "X";
bad.description = "krátký text";
bad.email = "neni-email";
bad.color_primary = "red";
bad.links = ["ftp://spatny.odkaz"];
bad.consent = false;
const errs = M.validate(bad);
const fields = errs.map(e => e.field).sort();
assert.deepStrictEqual(fields, ["color_primary", "company_name", "consent", "description", "email", "links"],
  "unexpected error fields: " + JSON.stringify(fields));
assert.ok(errs.every(e => typeof e.msg === "string" && e.msg.length > 5), "messages present");

// 3) one error per field max (inline UI shows a single message)
const dup = structuredClone(good);
dup.links = ["nope", "also-nope"];
assert.strictEqual(M.validate(dup).filter(e => e.field === "links").length, 1);

// 4) brief assembly + YAML round-trip
const brief = M.buildBrief(good, "2026-07-08");
assert.strictEqual(brief.meta.intake, "quick");
assert.strictEqual(brief.meta.brief_id, "vinarstvi-kamenny-vrch");
assert.strictEqual(brief.identity.tone, "professional", "empty tone falls back to professional");
assert.strictEqual(brief.sections.hero.mode, "generate");
assert.strictEqual(brief.sections.contact.email, good.email);
assert.strictEqual(brief.tech.contact_form.recipient_email, good.email);
assert.strictEqual(brief.visual.font_pair, "", "AI picks the font pair");
assert.strictEqual(brief.intake.links.length, 2);

const yamlText = M.toYaml(brief);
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
assert.strictEqual(parsed.identity.company_name, good.company_name);
assert.strictEqual(parsed.visual.color_primary, "#5E1B33");
assert.strictEqual(parsed.intake.notes, good.notes);
assert.deepStrictEqual(parsed.sections.references.items, []);

console.log("smoke test OK — quick intake model valid, YAML parses, slug =", brief.meta.brief_id);
