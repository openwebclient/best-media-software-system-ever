import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildJellyfinBootstrapUserData } from '../jellyfinUserData.ts';

describe('jellyfinUserData', () => {
  it('should render AL2023 UserData pulling tarball from S3 and seeding normalized BaseUrl', () => {
    const ud = buildJellyfinBootstrapUserData({
      bootstrapBucketName: 'my-bootstrap-bucket',
      imageTarballKey: 'images/jellyfin.tar.gz',
      basePath: '/jellyfin/',
      containerPort: 8096,
    });
    const rendered = ud.render();
    assert.match(rendered, /s3:\/\/my-bootstrap-bucket\/images\/jellyfin\.tar\.gz/);
    assert.match(rendered, /<BaseUrl>\/jellyfin<\/BaseUrl>/);
    assert.match(rendered, /-p 8096:8096/);
  });
});
