/** Renders the clean commercial utility header slot (`<sbc-app-version>` + blended `<sbc-devtools-overlay>`). */
export function renderShellControlsHtml(): string {
  return `
    <sbc-app-version></sbc-app-version>
    <sbc-devtools-overlay id="bmsse-devtools"></sbc-devtools-overlay>
  `;
}
