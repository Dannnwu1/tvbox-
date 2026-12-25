# TVBox Source Aggregator (Cloudflare Pages Edition)

This project automatically aggregates TVBox sources. It is designed to run on Cloudflare Pages, using Pages Functions for the backend so the frontend and backend can be deployed together with minimal maintenance.

## Features

- **Automatic search:** Searches GitHub for TVBox source files.
- **Source aggregation:** Downloads and merges sources, removes duplicate entries, and creates a unified subscription file.
- **Stable subscription URL:** Provides a consistent URL for your TVBox client.
- **Simple deployment:** Deploy the frontend and backend together as a Cloudflare Pages project.
- **Manual updates:** Start an aggregation task from the web interface.

---

## Deployment Guide

### Step 1: Create a GitHub token

The token authorizes the application to search GitHub for source files.

1. Visit the [GitHub personal access token page](https://github.com/settings/tokens/new).
2. For **Note**, enter a recognizable name, such as `TVBox-Project-Key`.
3. Choose an expiration period.
4. Select only the `public_repo` scope.
5. Select **Generate token**.
6. Copy the token and store it securely. It is only shown once.

### Step 2: Create and configure a Cloudflare Pages project

1. **Create a Pages project:**
   - Sign in to Cloudflare and open **Workers & Pages**. The dashboard labels may change; choose the option to create a **Pages** project or import an existing Git repository.
   - Create a **Pages** project, not a standalone Worker or a Worker with only static assets. The file `frontend/_worker.js` uses the Pages Functions Advanced Mode Module Worker format. If you see “Bindings cannot be added to a Worker that only has static assets,” return and choose Pages.

2. **Connect your GitHub repository:**
   - Select the repository containing this project and choose **Begin setup**.

3. **Configure the build:**
   - **Project name:** Choose a name, such as `my-tvbox-aggregator`.
   - **Production branch:** Select `main`.
   - **Framework preset:** Select `None`.
   - **Build command:** Leave blank.
   - **Build output directory:** Enter `frontend`.

4. **Deploy for the first time:**
   - Select **Save and Deploy** and wait for the deployment to finish.

5. **Add the GitHub token as a Secret:**
   - In your Pages project, open **Settings** → **Variables and Secrets** → **Add** → **Secret**.
   - Set **Name** to `GH_TOKEN` and paste your token into **Value**, then save.
   - Add it as a **Secret**, not a plain-text variable. Cloudflare encrypts Secrets when saved; there is no separate **Encrypt** button.
   - If you use Preview deployments, add the Secret to the Preview environment too.

6. **Create and bind a KV namespace:**
   - In the same Cloudflare account, open [Workers KV](https://dash.cloudflare.com/?to=/:account/workers/kv/namespaces), select **Create instance**, and create a namespace. Opening the binding dropdown does not create one.
   - In your **Pages project**, open **Settings** → **Bindings** → **Add** → **KV namespace**.
   - Set **Variable name** to `TVBOX_KV` exactly (case-sensitive; the code reads `env.TVBOX_KV`).
   - Select the namespace you created. Its name can differ from the binding variable name.
   - If you use Preview deployments, add the binding to the Preview environment too.
   - Save the binding and redeploy the project for it to take effect.

### Step 3: Use the application

1. Open your project URL from the Pages project overview (for example, `https://my-tvbox-aggregator.pages.dev`).
2. Select **Start Aggregation** and wait for the task to finish.
3. Your subscription URL is `https://<your-project-url>/subscribe.json`.

### Step 4: (Optional) Add a custom domain

1. In your Pages project settings, open **Custom domains**.
2. Follow Cloudflare's instructions to add your domain and configure DNS.
3. Your subscription URL will then be `https://<your-custom-domain>/subscribe.json`.

---


