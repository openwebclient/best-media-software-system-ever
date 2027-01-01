/** Canonical frozen infrastructure defaults shared across cloud media host policy and CDK stacks. */
export const INFRA_DEFAULTS = Object.freeze({
  JELLYFIN_BASE_PATH: '/jellyfin',
  HOST_VOLUME_SIZE_GB: 30,
  EC2_VOLUME_SIZE_GB: 20,
  PROD_BOOTSTRAP_RETENTION_DAYS: 30,
  NON_PROD_BOOTSTRAP_RETENTION_DAYS: 7,
  IMAGE_TARBALL_KEY: 'images/jellyfin-arm64.tar.gz',
  AUTO_STOP_SCHEDULE_EXPRESSION: 'cron(0 2 * * ? *)',
});
