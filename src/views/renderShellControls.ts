/** Renders the clean commercial utility header slot (screen-reader `<sbc-app-version>` + compact `<sbc-devtools-overlay>`). */
export function renderShellControlsHtml(): string {
  return `
    <span class="bmsse-sr-only"><sbc-app-version></sbc-app-version></span>
    <sbc-devtools-overlay id="bmsse-devtools" compact></sbc-devtools-overlay>
  `;
}
