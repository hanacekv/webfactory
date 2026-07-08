# webfactory

Client-facing **quick intake form** for the AI web factory (service *WebFactory*
by Ajtík.eu). Only three fields are required — company name, description,
e-mail — everything else is optional; missing answers default to AI generation
per the layout-manifest model. The form emits `brief-<id>.yaml` with
`meta.intake: quick`; the full canonical data model (used later in production)
is `docs/brief-template.yaml`.

**Live:** https://webfactory.ajtik.eu

## How it works

Pure static site — no backend, no build step, no dependencies.

- `site/index.html` — the form (Czech UI): 3 required fields + collapsed optional details
- `site/js/brief-model.js` — pure logic: field-keyed validation, YAML emitter, quick-brief assembly (Node-testable)
- `site/js/form.js` — DOM glue: inline per-field errors (blur + submit), live counter, submit
- `site/css/style.css` — styling, Ajtík.eu text logo, dark mode via `prefers-color-scheme`

Submit behaviour: with `WEB3FORMS_KEY` set (top of `form.js`) the YAML is sent
via Web3Forms to `RECIPIENT_EMAIL`; without a key the form falls back to
download + mailto, so it works with zero configuration.

## Local development

```bash
python3 -m http.server 8080 -d site
# open http://localhost:8080
node .github/smoke-test.mjs   # model tests
```

## Deployment

- `docker/Dockerfile` — nginx:alpine serving `site/`, `/health` returns 200
  (Swarm healthcheck for zero-downtime start-first updates)
- CI (`.github/workflows/ci.yml`): JS syntax check + model smoke test +
  HTML validation → multiarch image (amd64/arm64) → `ghcr.io/hanacekv/webfactory`
  → optional Dokploy webhook (`DOKPLOY_WEBHOOK` secret)
- Dokploy app builds from this repo (`docker/Dockerfile`) or pulls the GHCR image

## Roadmap

1. **this repo** — brief intake form
2. `static-web-template` — component library + manifest-driven site generation
   (design in the project docs: layout manifest, agent rules, CI gates)
3. orchestration — brief arrives → repo created from template → agent fills →
   preview at `<id>.preview.ajtik.eu` → client approval → production
