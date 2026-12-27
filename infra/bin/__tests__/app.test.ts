import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as cdk from 'aws-cdk-lib';
import { createMediaCdkApp } from '../app.ts';

describe('infra/bin/app', () => {
  it('should construct OpenClientMediaSpa stack in default spa mode and Unified stack in unified mode', () => {
    const spaApp = createMediaCdkApp(new cdk.App({ context: { stage: 'dev', mode: 'spa' } }));
    assert.ok(spaApp.node.tryFindChild('OpenClientMediaSpa-dev'));

    const unifiedApp = createMediaCdkApp(new cdk.App({ context: { stage: 'dev', mode: 'unified' } }));
    assert.ok(unifiedApp.node.tryFindChild('OpenClientJellyfinHost-dev'));
    assert.ok(unifiedApp.node.tryFindChild('OpenClientUnifiedMedia-dev'));
  });
});
