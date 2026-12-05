# Nexora-Edu Repository Instructions

## Official Git Repository & Dual-Push Deployment Workflow
- **Main Repository (ACTIVE):** `https://github.com/nexora-edu-1207/Nexora-Edu.git`
- **Vercel Deploy Mirror:** `https://github.com/Aman-2712/nexora-edu.git` (temporarily linked to Vercel project `nexora-edu` / `prj_CLOsryny0937hCagnScc5pzAqsll` under team `team_Giu978tRBugd8p9nRb6usIj1` while the Nexora-account Vercel cooldown clears)
- **Previous Repository (DEPRECATED — DO NOT USE):** `Nexora-1207/Nexora-Full-Stack-Application.git` is retired and no longer used.

### Rules for All Chats & Sessions
1. **Dual-Push on `origin main`**: `origin` is configured with dual `--push` URLs so `git push origin main` automatically pushes to **both** `nexora-edu-1207/Nexora-Edu.git` and `Aman-2712/nexora-edu.git`. Verify `git remote -v` shows `nexora-edu-1207/Nexora-Edu.git` (fetch + push) and `Aman-2712/nexora-edu.git` (push) before pushing.
2. **Triggering Vercel Production Deployment**: Because Vercel Hobby blocks automatic Git-webhook builds when commits are pushed by `nexora-edu-1207` to `Aman-2712/nexora-edu`, trigger the production deployment after pushing via `vercel-plugin_vercel`'s `create_deployment` (`project: "prj_CLOsryny0937hCagnScc5pzAqsll"`, `teamId: "team_Giu978tRBugd8p9nRb6usIj1"`, `gitSource: { type: "github", org: "Aman-2712", repo: "nexora-edu", ref: "main", sha: "<COMMIT_SHA>" }`) and confirm `state: "READY"`.
