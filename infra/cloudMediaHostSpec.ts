import { INFRA_DEFAULTS } from './config/infraDefaults.ts';

/** Supported cloud providers for hosting a self-hosted media origin (e.g. Jellyfin) behind TLS. */
export type MediaHostProvider =
  | 'aws'
  | 'gcp'
  | 'oracle-cloud'
  | 'heroku'
  | 'fly-io'
  | 'self-hosted';

/** Vendor-neutral media-server hosting contract unifying cost controls and storage lifecycle. */
export interface MediaOriginHostSpec {
  readonly stage: string;
  readonly provider?: MediaHostProvider;
  readonly basePath?: string;
  readonly volumeSizeGb?: number;
  readonly enableAutoStopSchedule?: boolean;
  readonly bootstrapRetentionDays?: number;
}

/** Normalized free-tier-friendly policy derived from a vendor-neutral `MediaOriginHostSpec`. */
export interface ResolvedMediaHostPolicy {
  readonly stage: string;
  readonly provider: MediaHostProvider;
  readonly isProduction: boolean;
  readonly basePath: string;
  readonly volumeSizeGb: number;
  readonly enableAutoStopSchedule: boolean;
  readonly bootstrapRetentionDays: number;
  readonly retainStatefulVolumes: boolean;
  readonly zeroNatGateway: boolean;
}

/** Provider primitive mapping for running a private/public media origin across clouds. */
export const CLOUD_MEDIA_HOST_MAP: Readonly<
  Record<MediaHostProvider, { compute: string; tlsEdge: string; storage: string }>
> = Object.freeze({
  aws: {
    compute: 'ARM64 EC2 (Graviton) + EventBridge Idle Auto-Stop',
    tlsEdge: 'CloudFront VPC Origin ($0 ALB, $0 NAT Gateway)',
    storage: 'GP3 EBS Volume + S3 Bootstrap Lifecycle',
  },
  gcp: {
    compute: 'e2-micro / ARM Compute Engine + Instance Schedule',
    tlsEdge: 'Cloudflare Tunnel / Caddy HTTPS / Cloud Load Balancer',
    storage: 'Persistent Disk + Cloud Storage Lifecycle',
  },
  'oracle-cloud': {
    compute: 'Always-Free Ampere ARM VM (up to 4 OCPU / 24 GB RAM)',
    tlsEdge: 'Caddy Automatic Let’s Encrypt HTTPS',
    storage: '200 GB Always-Free Block Volume',
  },
  heroku: {
    compute: 'Docker Container Dyno (Eco / Basic)',
    tlsEdge: 'Heroku Automated Certificate Management (TLS)',
    storage: 'External S3 / R2 Object Storage (ephemeral dyno disk)',
  },
  'fly-io': {
    compute: 'Fly Machine with auto_stop_machines enabled',
    tlsEdge: 'Fly Anycast TLS Edge',
    storage: 'Fly Persistent Volume',
  },
  'self-hosted': {
    compute: 'Local Mac / Linux / NAS Docker Host',
    tlsEdge: 'Cloudflare Tunnel or Tailscale HTTPS',
    storage: 'Local Disk / NAS RAID',
  },
});

/** Resolves cost-optimized defaults for hosting a media server on any cloud provider. */
export const resolveMediaHostPolicy = (spec: MediaOriginHostSpec): ResolvedMediaHostPolicy => {
  const isProduction = ['prd', 'prod', 'production'].includes(spec.stage.toLowerCase());

  return Object.freeze({
    stage: spec.stage,
    provider: spec.provider ?? 'aws',
    isProduction,
    basePath: spec.basePath ?? INFRA_DEFAULTS.JELLYFIN_BASE_PATH,
    volumeSizeGb: spec.volumeSizeGb ?? INFRA_DEFAULTS.HOST_VOLUME_SIZE_GB,
    enableAutoStopSchedule: spec.enableAutoStopSchedule ?? !isProduction,
    bootstrapRetentionDays: spec.bootstrapRetentionDays ?? (isProduction ? INFRA_DEFAULTS.PROD_BOOTSTRAP_RETENTION_DAYS : INFRA_DEFAULTS.NON_PROD_BOOTSTRAP_RETENTION_DAYS),
    retainStatefulVolumes: isProduction,
    zeroNatGateway: true,
  });
};
