# Localization Guide (`best-media-software-system-ever`)

Localization is powered by `createI18n` and the 7 built-in locale dictionaries from `shared-browser-client-components` (`en-US`, `es-419`, `fr-FR`, `de-DE`, `pt-BR`, `ja-JP`, `ar-SA`).

---

## Runtime Locale & RTL Propagation

- **Changing locale:** Users can switch locales through the `sbc-settings-router` UI or via `app.setLocale('ar-SA')`.
- **Automatic RTL layout:** When an RTL locale (`ar-SA`) is selected, the composer updates `i18n` and propagates `dir="rtl"` onto the mounted shell and document root so navigation, carousels, and player controls mirror cleanly.
- **Live test verification:** `tests/composer.test.mjs` verifies end-to-end locale switching and RTL propagation under the Jellyfin DI workflow.

---

## Adding New Strings or Locales

1. Add canonical `en-US` translation keys in `shared-browser-client-components/src/core/locales.ts`.
2. Add corresponding translations for the remaining built-in locales, keeping interpolation tokens (e.g., `{count}`, `{title}`) intact.
3. Rebuild `shared-browser-client-components` (`npm run build:lib`), then run `npm test` in `best-media-software-system-ever` to confirm view rendering and RTL behavior remain green.
