import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { trimEdgeSlashes } from '#utils';

/**
 * Bootstrap options for seeding a private ARM64 Jellyfin container via S3 Gateway Endpoint.
 */
export interface JellyfinBootstrapOptions {
  bootstrapBucketName: string;
  imageTarballKey: string;
  basePath: string;
  containerPort: number;
}

/**
 * Generates an Amazon Linux 2023 ARM64 `UserData` script that installs Docker via S3-backed
 * regional AL2023 repos, loads a pre-staged `jellyfin/jellyfin` image tarball, seeds the
 * `/jellyfin` subpath `network.xml`, and launches the container with zero NAT Gateway egress.
 */
export const buildJellyfinBootstrapUserData = (options: JellyfinBootstrapOptions): ec2.UserData => {
  const userData = ec2.UserData.forLinux();
  const normalizedBase = trimEdgeSlashes(options.basePath);

  userData.addCommands(
    'set -euo pipefail',
    'dnf install -y docker',
    'systemctl enable --now docker',
    'mkdir -p /srv/jellyfin/config/config /srv/jellyfin/cache /srv/jellyfin/media',
    `cat <<'EOF' > /srv/jellyfin/config/config/network.xml`,
    '<?xml version="1.0" encoding="utf-8"?>',
    '<NetworkConfiguration xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">',
    `  <BaseUrl>/${normalizedBase}</BaseUrl>`,
    '  <EnablePublishedServerUriByRequest>true</EnablePublishedServerUriByRequest>',
    '</NetworkConfiguration>',
    'EOF',
    `aws s3 cp "s3://${options.bootstrapBucketName}/${options.imageTarballKey}" - | gunzip | docker load`,
    `aws s3 sync "s3://${options.bootstrapBucketName}/media/" /srv/jellyfin/media/ || true`,
    'docker rm -f openclient-jellyfin || true',
    [
      'docker run -d --name openclient-jellyfin --restart unless-stopped',
      `-p ${options.containerPort}:8096`,
      '-v /srv/jellyfin/config:/config',
      '-v /srv/jellyfin/cache:/cache',
      '-v /srv/jellyfin/media:/media:ro',
      'jellyfin/jellyfin:latest',
    ].join(' '),
  );

  return userData;
};
