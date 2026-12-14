// Scheduled backup for Cloudflare Pages when a GitHub push event is missed.
// Deploy separately as the golden-ray-villa-sync Worker. Keep the hook URL secret.
const origin = 'https://golden-ray-villa-83b.pages.dev';
const repo = 'https://github.com/itzaiguy/Goldenray-3d-model';

async function revision(url, branch = false) {
  const headers = { 'User-Agent': 'Golden-Ray-Villa-Sync' };
  const response = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error((branch ? 'GitHub' : 'Pages') + ' revision check failed, HTTP ' + response.status);
  const text = (await response.text()).trim();
  const sha = branch ? text.match(/Grit::Commit\/([a-f0-9]{40})<\/id>/)?.[1] : text;
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Unexpected revision');
  return sha;
}

export default {
  async scheduled(controller, env) {
    const [main, published] = await Promise.all([
      revision(repo + '/commits/main.atom', true),
      revision(origin + '/revision.txt?check=' + controller.scheduledTime),
    ]);
    if (main === published) return;

    // Avoid continuously rebuilding a broken revision. A new commit has a new key.
    const key = origin + '/.sync-attempt/' + main;
    if (await caches.default.match(key)) return;
    const response = await fetch(env.DEPLOY_HOOK, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Pages hook failed, HTTP ' + response.status);
    await caches.default.put(key, new Response('requested', {
      headers: { 'Cache-Control': 'public, max-age=21600' }
    }));
    console.log({ event: 'requested-publish', main, published });
  }
};
