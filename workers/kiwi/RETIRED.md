# positron-kiwi: deleted from Cloudflare 2026-12-01

Asked: *"yes"*, to deleting it once one relay did the job. It passed 0 frames: a Worker's `fetch()` cannot reach a receiver's port, so /radio/world/'s receivers were silent. `wrangler delete --name positron-kiwi` answered "Successfully deleted" and kiwi.positron.studio no longer answers.

Its job (the listed receivers and the plain-http microphones) is the site's `/kiwi/` route, `workers/view/src/kiwi.mjs`, which opens a raw TCP socket. The code was removed from the tree the same day and is in git history: `git show 6db0c51d:workers/kiwi/worker.mjs`.
