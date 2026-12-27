<div align="center">

# Localization Guide

**`best-media-software-system-ever` — Runtime locale switching, 7 built-in dictionaries & automatic RTL `ar-SA` layout propagation**

[![Back to README](https://img.shields.io/badge/Docs-README-0ea5e9.svg)](../../README.md)
[![Locales: 7 Built-In](https://img.shields.io/badge/Locales-7%20Built--In%20%2B%20RTL-22c55e.svg)](#runtime-locale--rtl-propagation)

[<kbd>&nbsp;README&nbsp;</kbd>](../../README.md) [<kbd>&nbsp;Architecture&nbsp;</kbd>](../explanation/architecture.md) [<kbd>&nbsp;Testing & CI&nbsp;</kbd>](../how-to/testing-and-ci.md)

</div>

> [!NOTE]
> Localization is powered by `createI18n` and the 7 built-in locale dictionaries from `shared-browser-client-components` (`en-US`, `es-419`, `fr-FR`, `de-DE`, `pt-BR`, `ja-JP`, `ar-SA`).

---

## Runtime Locale & RTL Propagation

- **Changing locale:** Users can switch locales through the `sbc-settings-router` UI or via `app.setLocale('ar-SA')`.
- **Automatic RTL layout:** When an RTL locale (`ar-SA`) is selected, the composer updates `i18n` and propagates `dir="rtl"` onto the mounted shell and document root so navigation, carousels, and player controls mirror cleanly.
- **Live test verification:** `tests/integration/composer.integration.test.ts` verifies end-to-end locale switching and RTL propagation under the Jellyfin DI workflow.

---

## Adding New Strings or Locales

1. Add canonical `en-US` translation keys in `openwebclient/packages/core/src/locales.ts`.
2. Add corresponding translations for the remaining built-in locales, keeping interpolation tokens (e.g., `{count}`, `{title}`) intact.
3. Rebuild `openwebclient/` (`npm run build:lib`), then run `npm test` in `best-media-software-system-ever` to confirm view rendering and RTL behavior remain green.

---

## Where to Go Next

- **Status:** You have the runtime locale and RTL workflow for `best-media-software-system-ever`.
- **Next Logical Steps:** [**✅ Testing & CI Guide →**](./testing-and-ci.md) &nbsp;·&nbsp; [**← How-To Guides**](./README.md) &nbsp;·&nbsp; [**📚 Docs Hub →**](../README.md)
