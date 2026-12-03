# Pull request previews

The preview builder compiles the PR head on a GitHub-hosted runner. The publisher runs from trusted upstream code and sends static output to `rdgbeatty/atow-chargen-previews`. Preview links use `https://atow-chargen-previews.ryanbeatty.net/pr-<number>/`.

## Hosting setup

1. In `rdgbeatty/atow-chargen-previews`, create a `gh-pages` branch with an empty `.nojekyll` file at its root. In **Settings → Pages**, select **Deploy from a branch**, then `gh-pages` and `/ (root)`.
2. Verify `ryanbeatty.net` for GitHub Pages in the `rdgbeatty` account using GitHub's TXT record. Add a DNS-only CNAME for `atow-chargen-previews.ryanbeatty.net` pointing to `rdgbeatty.github.io`. Set the custom domain on the preview repository's Pages settings and enable **Enforce HTTPS** once the certificate is ready.
3. Create an expiring fine-grained GitHub token for `rdgbeatty/atow-chargen-previews` with **Contents: Read and write**. Share it securely with the upstream maintainer who will configure the environment secret. Rotate it before expiration.

## Upstream setup

1. Merge the workflow and publisher files into `aerollen/atow-chargen`'s default branch.
2. Create the `pr-previews` Actions environment in `aerollen/atow-chargen`. Restrict deployments to the `master` branch and add the token as the `PREVIEW_PUBLISH_TOKEN` environment secret.
3. After HTTPS is working, set the upstream repository Actions variable `PR_PREVIEWS_ENABLED` to `true`.
4. Open or update a fork PR. Approve the build if GitHub requires it. Confirm the comment appears after Pages serves the preview, an update refreshes the same link, and closing the PR removes its directory. Try two open PRs to check that publishing one preserves the other.

The publisher treats the build archive as untrusted data, validates its paths and size, and derives the PR number and revision from GitHub. It posts with the upstream `GITHUB_TOKEN`. The publishing token can modify the preview repository, and the upstream maintainers with control over the publishing workflow are trusted with that access.
