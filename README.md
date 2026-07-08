# webfactory

Client-facing intake form for the AI web factory. Clients fill in a structured
brief; the form validates it and produces `brief-<id>.yaml` — the exact input
of the site-generation pipeline (see `docs/brief-template.yaml` for the data
model with limits and rules).

**Live:** https://webfactory.ajtik.eu

## How it works

Pure static site — no backend, no build step, no dependencies.

- `site/index.html` — the form (Czech UI), field structure mirrors the brief template 1:1
- `site/js/brief-model.js` — pure logic: validation rules, YAML emitter, brief assembly (Node-testable)
- `site/js/form.js` — DOM glue: dynamic rows, live counters, conditional blocks, submit
- `site/css/style.css` — styling, dark mode via `prefers-color-scheme`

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
