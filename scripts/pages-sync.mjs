// Scheduled backup for Cloudflare Pages when a GitHub push event is missed.
// Deploy separately as the golden-ray-villa-sync Worker. Keep the hook URL secret.
const origin = 'https://golden-ray-villa-83b.pages.dev';
const repo = 'https://api.github.com/repos/itzaiguy/Goldenray-3d-model';

async function revision(url, headers = {}) {
  const response = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('Revision check failed, HTTP ' + response.status);
  const sha = (await response.text()).trim();
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Unexpected revision');
  return sha;
}

export default {
  async scheduled(controller, env) {
    const [main, published] = await Promise.all([
      revision(repo + '/commits/main', {
        'User-Agent': 'Golden-Ray-Villa-Sync',
        'Accept': 'application/vnd.github.sha',
      }),
      revision(origin + '/revision.txt?check=' + controller.scheduledTime),
    ]);
    if (main === published) return;

    // Avoid continuously rebuilding a broken revision. A new commit has a new key.
    const key = origin + '/.sync-attempt/' + main;
    if (await caches.default.match(key)) return;
    const response = await fetch(env.DEPLOY_HOOK, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Pages hook failed, HTTP ' + response.status);
    await caches.default.put(key, new Response('requested', {
      headers: { 'Cache-Control': 'public, max-age=21600' }
    }));
    console.log({ event: 'requested-publish', main, published });
  }
};
