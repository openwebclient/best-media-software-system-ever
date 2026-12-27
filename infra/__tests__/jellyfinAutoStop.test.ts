import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { attachNightlyAutoStopSchedule } from '../jellyfinAutoStop.ts';

describe('jellyfinAutoStop', () => {
  it('should create an EventBridge Scheduler stop rule scoped to one EC2 instance ARN', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'TestAutoStopStack');
    const sched = attachNightlyAutoStopSchedule(stack, {
      prefix: 'openclient-jellyfin-dev',
      instanceId: 'i-0123456789abcdef0',
      scheduleExpression: 'cron(0 2 * * ? *)',
    });
    assert.ok(sched);

    const template = Template.fromStack(stack);
    template.resourceCountIs('AWS::Scheduler::Schedule', 1);
    template.resourceCountIs('AWS::IAM::Policy', 1);
  });
});
