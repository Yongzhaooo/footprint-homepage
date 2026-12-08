# Agent instructions

Read [CONTRIBUTING.md](CONTRIBUTING.md) before your first change: it says how a change
moves from a branch to `main` and what you may do without asking. [README.md](README.md)
owns the content-directory contract and the tool usage.

Rules that keep the engine usable by everyone:

- **No personal content in the engine.** `site/` and `scripts/` must work for any person;
  names, places, posts and mascots belong in a content directory. `example/` is a fictional
  person and stays fictional.
- **No mascot in the engine.** `site/guide.js` returns `''` on purpose; users draw their own
  with `site/pixel.js`. Do not add a default character.
- **Strict CSP.** The page must run under `default-src 'self'`: no inline `<script>`,
  `<style>` or `style=""`, no third-party requests at runtime. Set dynamic styles through
  CSSOM (`el.style.setProperty`), self-host every asset.
- **Both languages.** Every UI string goes into `site/i18n.js` in `en` and `zh` together.
- **One content contract.** A change to what a content directory may contain updates, in the
  same pull request, the README table, the header comment in `scripts/build.mjs`,
  `example/` and, when it can fail, `scripts/check.mjs`.
- **Cache safety.** Engine files import each other with `?v=__V__`; keep that on any new
  module or stylesheet so `build.mjs` can stamp it.
- **Privacy.** Never commit `.cache/` (browser profiles with login cookies, raw downloads),
  real exports, or exact photo coordinates. `xhs-export.mjs` is for the user's own account.

Run `npm test` before you push. For a visual change, build the example
(`npm run build && npm run serve`) and check a desktop and a 390 px wide phone viewport.
