/**
 * Generates OEM packaging descriptors for packaged Smart TV releases
 * (Samsung Tizen `.wgt` `config.xml` and LG webOS `.ipk` `appinfo.json`).
 */

export function renderTizenConfigXml(targetConfig, releaseId) {
  const pkgId = targetConfig.packaging?.packageId || 'org.openclient.media.tizen';
  const tizenVer = targetConfig.packaging?.tizenVersion || '4.0';
  return `<?xml version="1.0" encoding="UTF-8"?>
<widget xmlns="http://www.w3.org/ns/widgets" xmlns:tizen="http://tizen.org/ns/widgets" id="${pkgId}" version="0.1.0">
  <name>${targetConfig.displayName}</name>
  <content src="index.html"/>
  <tizen:application id="${pkgId}.app" package="${pkgId}" required_version="${tizenVer}"/>
  <tizen:profile name="tv-samsung"/>
  <description>Composed build-once release (${releaseId})</description>
</widget>
`;
}

export function renderWebosAppInfo(targetConfig, releaseId) {
  return JSON.stringify(
    {
      id: targetConfig.packaging?.appId || 'org.openclient.media.webos',
      version: '0.1.0',
      vendor: targetConfig.packaging?.vendor || 'OpenClient Contributors',
      type: 'web',
      main: 'index.html',
      title: targetConfig.displayName,
      releaseId,
    },
    null,
    2,
  );
}
