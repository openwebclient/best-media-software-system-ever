import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { APP_EVENTS, TELEMETRY_EVENTS, isAppEvent, isTelemetryEvent } from '../eventChannels.ts';

describe('eventChannels', () => {
  it('freezes APP_EVENTS and validates all canonical app event names', () => {
    assert.equal(Object.isFrozen(APP_EVENTS), true);
    for (const event of Object.values(APP_EVENTS)) assert.equal(isAppEvent(event), true);
    assert.equal(isAppEvent('app:unknown'), false);
    assert.equal(isAppEvent(null), false);
  });

  it('freezes TELEMETRY_EVENTS and validates all canonical telemetry event names', () => {
    assert.equal(Object.isFrozen(TELEMETRY_EVENTS), true);
    for (const event of Object.values(TELEMETRY_EVENTS)) assert.equal(isTelemetryEvent(event), true);
    assert.equal(isTelemetryEvent('telemetry:unknown'), false);
    assert.equal(isTelemetryEvent(42), false);
  });
});
