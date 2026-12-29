import { deflateSync } from 'node:zlib';
import type { TargetConfig, TargetPackagingConfig } from '../../src/shared/types/index.ts';
import { isRecord, safeJsonParse } from '../../src/shared/utils/index.ts';
import { OEM_CANVAS_BACKGROUND_COLOR } from '../../src/shared/styles/themeTokens.ts';

const crc32 = (buf: Buffer): number => {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i] ?? 0;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const pngChunk = (type: string, data: Buffer): Buffer => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 4, 'ascii');

  const body = Buffer.concat([head.subarray(4), data]);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(body), 0);

  return Buffer.concat([head, data, tail]);
};

/** Generates a minimal valid RGBA PNG tile required by LG webOS (`icon.png`/`largeIcon.png`) and Samsung Tizen. */
export const buildTvLauncherIconPng = (size: number): Buffer => {
  const rowBytes = 1 + size * 4;
  const raw = Buffer.alloc(rowBytes * size);

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0;
    for (let x = 0; x < size; x += 1) {
      const px = rowStart + 1 + x * 4;
      const inBadge = x >= size * 0.14 && x <= size * 0.86 && y >= size * 0.14 && y <= size * 0.86;
      raw[px] = inBadge ? 229 : 11;
      raw[px + 1] = inBadge ? 9 : 12;
      raw[px + 2] = inBadge ? 20 : 16;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
};

export const renderTizenConfigXml = (targetConfig: TargetConfig, releaseId: string): string => {
  const pkgId = targetConfig.packaging?.packageId || 'org.openclient.media.tizen';
  const tizenVer = targetConfig.packaging?.tizenVersion || '4.0';
  return `<?xml version="1.0" encoding="UTF-8"?>
<widget xmlns="http://www.w3.org/ns/widgets" xmlns:tizen="http://tizen.org/ns/widgets" id="${pkgId}" version="0.1.0">
  <name>${targetConfig.displayName}</name>
  <icon src="icon.png"/>
  <content src="index.html"/>
  <tizen:application id="${pkgId}.app" package="${pkgId}" required_version="${tizenVer}"/>
  <tizen:profile name="tv-samsung"/>
  <tizen:privilege name="http://tizen.org/privilege/internet"/>
  <description>Composed build-once release (${releaseId})</description>
</widget>
`;
};

export const renderWebosAppInfo = (targetConfig: TargetConfig, releaseId: string): string => {
  return JSON.stringify(
    {
      id: targetConfig.packaging?.appId || 'org.openclient.media.webos',
      version: '0.1.0',
      vendor: targetConfig.packaging?.vendor || 'OpenClient Contributors',
      type: 'web',
      main: 'index.html',
      title: targetConfig.displayName,
      icon: 'icon.png',
      largeIcon: 'largeIcon.png',
      bgColor: OEM_CANVAS_BACKGROUND_COLOR,
      releaseId,
    },
    null,
    2,
  );
};

const parsePackaging = (raw: unknown): TargetPackagingConfig | undefined => {
  if (!isRecord(raw)) return undefined;
  return {
    ...(typeof raw['format'] === 'string' ? { format: raw['format'] } : {}),
    ...(typeof raw['packageId'] === 'string' ? { packageId: raw['packageId'] } : {}),
    ...(typeof raw['tizenVersion'] === 'string' ? { tizenVersion: raw['tizenVersion'] } : {}),
    ...(typeof raw['appId'] === 'string' ? { appId: raw['appId'] } : {}),
    ...(typeof raw['vendor'] === 'string' ? { vendor: raw['vendor'] } : {}),
  };
};

/** Parses and validates a JSON target release profile file into a strict `TargetConfig`. */
export const parseTargetConfigFile = (rawText: string, filePath: string): TargetConfig => {
  const raw = safeJsonParse(rawText);
  if (!isRecord(raw) || typeof raw['targetId'] !== 'string' || !raw['targetId']) {
    throw new TypeError(`Invalid target config in ${filePath}: missing targetId`);
  }

  const packaging = parsePackaging(raw['packaging']);
  return {
    targetId: raw['targetId'],
    displayName: typeof raw['displayName'] === 'string' ? raw['displayName'] : raw['targetId'],
    ...(typeof raw['authMode'] === 'string' ? { authMode: raw['authMode'] } : {}),
    ...(isRecord(raw['featureFlags']) ? { featureFlags: raw['featureFlags'] } : {}),
    ...(isRecord(raw['deviceOverrides']) ? { deviceOverrides: raw['deviceOverrides'] } : {}),
    ...(packaging !== undefined ? { packaging } : {}),
  };
};
