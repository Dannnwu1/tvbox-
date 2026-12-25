// --- TVBox Aggregator _worker.js - Final Version 4.1 (CORS Fix) ---
// This version reinstates the critical CORS headers that were mistakenly removed
// during the simplification process. This is the direct fix for the
// "net::ERR_BLOCKED_BY_RESPONSE.NotSameOrigin" error.

/**
 * Creates a standard JSON response object with essential CORS headers.
 * @param {any} data - The data to be stringified.
 * @param {number} status - The HTTP status code.
 * @returns {Response}
 */
function jsonResponse(data, status = 200) {
    const headers = {
        'Content-Type': 'application/json;charset=UTF-8',
        'Access-Control-Allow-Origin': '*', // Allow any origin
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', // Allow common methods
        'Access-Control-Allow-Headers': 'Content-Type, Authorization', // Allow common headers
    };
    return new Response(JSON.stringify(data, null, 2), { status, headers });
}

/**
 * The core aggregation logic. This function runs in the background.
 * @param {string} taskId - The unique ID for this task.
 * @param {object} env - The environment object containing secrets and bindings.
 */
async function runAggregation(taskId, env) {
    const logs = [];
    const log = (message) => logs.push(`[${new Date().toISOString()}] ${message}`);

    let taskState = { status: 'running', logs: '' };
    const updateTaskState = async () => {
        taskState.logs = logs.join('\n');
        // Persist the task state to KV so it can be polled.
        if (env.TVBOX_KV) {
            await env.TVBOX_KV.put(taskId, JSON.stringify(taskState));
        }
    };

    try {
        log('Task started: aggregating TVBox sources.');
        await updateTaskState();

        // 1. Search GitHub.
        log('Step 1/3: Searching GitHub...');
        const ghToken = env.GH_TOKEN;
        if (!ghToken) throw new Error('Configuration error: GH_TOKEN secret is missing.');

        const query = 'q=sites+spider+extension:json+tvbox';
        const searchUrl = `https://api.github.com/search/code?${query}`;
        const searchResponse = await fetch(searchUrl, {
            headers: {
                'Accept': 'application/vnd.github.v3+json',
                'Authorization': `token ${ghToken}`,
                'User-Agent': 'TVBox-Aggregator-Cloudflare'
            }
        });
        if (!searchResponse.ok) throw new Error(`GitHub API search failed: ${searchResponse.status}`);
        const searchResult = await searchResponse.json();
        const sourceUrls = searchResult.items.map(item => item.html_url.replace('https://github.com/', 'https://raw.githubusercontent.com/').replace('/blob/', '/'));

        if (sourceUrls.length === 0) {
            log('Warning: No source files found.');
            taskState.status = 'completed';
            await updateTaskState();
            return;
        }
        log(`Search complete. Found ${sourceUrls.length} potential sources.`);
        await updateTaskState();

        // 2. Download and merge.
        log('Step 2/3: Downloading and merging...');
        const downloadPromises = sourceUrls.map(url => fetch(url).then(res => res.json()).catch(() => null));
        const downloadResults = await Promise.all(downloadPromises);

        const aggregatedJson = { "sites": [], "lives": [], "rules": [] };
        const siteKeys = new Set();
        for (const sourceJson of downloadResults) {
            if (sourceJson && Array.isArray(sourceJson.sites)) {
                sourceJson.sites.forEach(site => {
                    if (site && site.key && !siteKeys.has(site.key)) {
                        aggregatedJson.sites.push(site);
                        siteKeys.add(site.key);
                    }
                });
            }
        }
        log(`Merge complete. Aggregated sites: ${aggregatedJson.sites.length}.`);
        await updateTaskState();

        // 3. Store the final result in KV.
        log('Step 3/3: Writing the final result to KV...');
        if (!env.TVBOX_KV) throw new Error('Configuration error: TVBOX_KV namespace is not bound.');

        await env.TVBOX_KV.put('latest_aggregated_result', JSON.stringify(aggregatedJson, null, 2));
        log('Write successful. Task completed.');

        taskState.status = 'completed';
        await updateTaskState();

    } catch (error) {
        log(`Task failed: ${error.message}`);
        taskState.status = 'failed';
        taskState.error = error.message;
        await updateTaskState();
    }
}

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);

        if (request.method === 'OPTIONS') {
            return new Response(null, {
                headers: {
                    'Access-Control-Allow-Origin': '*',
                    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
                    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
                }
            });
        }

        if (
            ['/api/start-task', '/api/task-status', '/subscribe.json'].includes(url.pathname) &&
            !env.TVBOX_KV
        ) {
            return jsonResponse({
                error: 'Configuration error: TVBOX_KV is not bound. Add the KV namespace under Pages project Settings > Bindings, then redeploy.'
            }, 500);
        }

        if (url.pathname === '/api/start-task' && request.method === 'POST') {
            const taskId = `task-${Date.now()}`;
            ctx.waitUntil(runAggregation(taskId, env));
            return jsonResponse({
                message: 'Task started. Check its status shortly.',
                taskId: taskId
            });
        }

        if (url.pathname === '/api/task-status') {
            const taskId = url.searchParams.get('taskId');
            if (!taskId) return jsonResponse({ error: 'Missing taskId.' }, 400);

            const taskStateJson = await env.TVBOX_KV.get(taskId);
            if (!taskStateJson) return jsonResponse({ status: 'pending', logs: 'Initializing task...' });

            return jsonResponse(JSON.parse(taskStateJson));
        }

        if (url.pathname === '/subscribe.json') {
            const latestResult = await env.TVBOX_KV.get('latest_aggregated_result');
            if (!latestResult) {
                return jsonResponse({ note: 'No aggregated data yet. Start an aggregation task first.' }, 404);
            }
            return new Response(latestResult, {
                headers: {
                    'Content-Type': 'application/json;charset=UTF-8',
                    'Access-Control-Allow-Origin': '*'
                }
            });
        }

        return env.ASSETS.fetch(request);
    }
};
