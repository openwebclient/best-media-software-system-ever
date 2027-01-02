/** Matches the DevTools WebSocket URL printed to stderr by headless Chrome. */
export const DEVTOOLS_WS_PORT_PATTERN = /DevTools listening on ws:\/\/[^:]+:(\d+)\//;

/** Extracts the numeric DevTools remote-debugging port from headless Chrome stderr output. */
export const extractDevToolsPort = (stderrBuffer: string): number | null => {
  const match = DEVTOOLS_WS_PORT_PATTERN.exec(stderrBuffer);
  return match?.[1] ? Number(match[1]) : null;
};
