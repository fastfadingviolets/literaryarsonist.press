# literaryarsonist.press

A personal site and blog. Each post is a Markdown file in `posts/`. Pushing to `main` puts it on the site, publishes it as a [standard.site](https://standard.site) record, and adds it to the feed that Buttondown emails to subscribers.

```
posts/*.md ─► GitHub Action ─► GitHub Pages ─► atproto record
                                    └─► rss.xml ─► Buttondown ─► inboxes
```

## Write a post

```sh
pnpm new "Title of the post"   # makes drafts/title-of-the-post.md
vim drafts/title-of-the-post.md
pnpm ready title-of-the-post   # dates it and moves it to posts/
pnpm dev                       # preview
git add posts && git commit -m "Post: title" && git push
```

**Pushing emails subscribers**, usually within about an hour.

- `drafts/` is not in git, because this repo is public. Drafts exist only on your machine.
- Never change a post's `rkey`: it ties the file to its record.
- Never rename a post once it's published. That could email it again. The Action stops if you do.
- Optional fields are `description` and `tags`. Unknown fields are errors.
- Put images in `public/images/` and link to them as `/images/cat.jpg`.

## Fix a post

Edit the file and push. The page, feed and record update. Emails already sent don't, and nor do Bluesky cards already posted.

## Remove a post

Delete the file and push. The page and feed item go, and the record stays until you remove it:

```sh
pnpm records                                  # shows the record's ID
read -rs ATPROTO_APP_PASSWORD && export ATPROTO_APP_PASSWORD
pnpm records --delete <id>                    # dry run
pnpm records --delete <id> --write
unset ATPROTO_APP_PASSWORD
```

## Change the blog's name, description or icon

Edit `src/site.config.ts` or `public/icon.png` (square, at least 256x256, under 1 MB). Push, then set the password as above and run `pnpm records --publication --write`. The Action doesn't do this part.

## When the Action fails

| Job | What it means | What to do |
|---|---|---|
| build | A post or the site has a problem. Nothing went live. | Read the `✗` line, fix it, push. |
| deploy | GitHub Pages failed. No records were written. | Re-run the failed jobs. |
| records | The site is live but its records are behind. | Re-run the failed jobs. It's safe to repeat. |

Only re-run the newest run, because an older one would publish older content.

An `HTTP 401` in the records job means the app password is wrong or revoked. Make a new one in Bluesky's settings, run `gh secret set ATPROTO_APP_PASSWORD`, revoke the old one, and re-run the job.

## Check everything locally

```sh
pnpm install
pnpm test && pnpm typecheck && pnpm build && pnpm check
```

Until the real account ID is in `src/site.config.ts`, use `pnpm check --allow-placeholder`.
