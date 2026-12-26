const baseUrl = String(process.env.STUDIO_BASE_URL || '').replace(/\/+$/, '');
const expectedCommit = String(process.env.EXPECTED_COMMIT || '').toLowerCase();

if (!baseUrl || !expectedCommit) {
  throw new Error('STUDIO_BASE_URL and EXPECTED_COMMIT are required.');
}

const deadline = Date.now() + 12 * 60 * 1000;
const expectedPrefix = expectedCommit.slice(0, 12);

while (Date.now() < deadline) {
  try {
    const response = await fetch(`${baseUrl}/api/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) {
      const health = await response.json();
      const deployedVersion = String(health.version || '').toLowerCase();
      if (
        health.ok === true &&
        health.service === 'royalty-2d-studio' &&
        deployedVersion.startsWith(expectedPrefix)
      ) {
        console.log(`Production is serving commit ${deployedVersion}.`);
        process.exit(0);
      }
      console.log(`Production is healthy but still serving ${deployedVersion || 'an unknown version'}; waiting for ${expectedPrefix}.`);
    } else {
      console.log(`Production health returned HTTP ${response.status}; waiting for deployment.`);
    }
  } catch (error) {
    console.log(`Production is not ready yet: ${error instanceof Error ? error.message : String(error)}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 10_000));
}

throw new Error(`Production did not serve commit ${expectedPrefix} within 12 minutes.`);
