import * as cdk from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as scheduler from 'aws-cdk-lib/aws-scheduler';
import type { Construct } from 'constructs';

/**
 * Parameters binding an EventBridge Scheduler nightly auto-stop guard to one EC2 instance.
 */
export interface AutoStopScheduleProps {
  prefix: string;
  instanceId: string;
  scheduleExpression: string;
}

/**
 * Attaches a `$0/month` EventBridge Scheduler rule with a strictly scoped `ec2:StopInstances`
 * role so on-demand demo compute cannot accidentally accrue 24/7 charges.
 */
export const attachNightlyAutoStopSchedule = (
  scope: Construct,
  props: AutoStopScheduleProps,
): scheduler.CfnSchedule => {
  const stack = cdk.Stack.of(scope);
  const instanceArn = stack.formatArn({
    service: 'ec2',
    resource: 'instance',
    resourceName: props.instanceId,
  });

  const schedulerRole = new iam.Role(scope, 'JellyfinAutoStopRole', {
    roleName: `${props.prefix}-autostop-role`,
    description: 'Least-privilege EventBridge Scheduler role stopping the single Jellyfin dev EC2 instance.',
    assumedBy: new iam.ServicePrincipal('scheduler.amazonaws.com'),
  });

  schedulerRole.addToPolicy(
    new iam.PolicyStatement({
      effect: iam.Effect.ALLOW,
      actions: ['ec2:StopInstances'],
      resources: [instanceArn],
    }),
  );

  return new scheduler.CfnSchedule(scope, 'JellyfinNightlyAutoStop', {
    name: `${props.prefix}-nightly-autostop`,
    description: 'Stops the on-demand Jellyfin EC2 instance nightly to enforce minimal-cost Tier 1 budget.',
    scheduleExpression: props.scheduleExpression,
    flexibleTimeWindow: { mode: 'OFF' },
    target: {
      arn: 'arn:aws:scheduler:::aws-sdk:ec2:stopInstances',
      roleArn: schedulerRole.roleArn,
      input: JSON.stringify({ InstanceIds: [props.instanceId] }),
    },
  });
};
