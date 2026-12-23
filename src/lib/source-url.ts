export function sourceUrl(): string {
  const owner = process.env.VERCEL_GIT_REPO_OWNER || "KKogaa";
  const repo = process.env.VERCEL_GIT_REPO_SLUG || "encaja";
  const commit = process.env.VERCEL_GIT_COMMIT_SHA;
  const repository = `https://github.com/${owner}/${repo}`;
  return commit ? `${repository}/tree/${commit}` : repository;
}
