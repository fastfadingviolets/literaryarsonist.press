# literaryarsonist.press

A personal site with a publication, Tenants of the House, at `/notes/`. It can have more than one. Each post is a Markdown file whose folder decides its publication: `posts/notes/foo.md` appears at `/notes/foo/`. Pushing to `main` puts it on the site, publishes it as a [standard.site](https://standard.site) record, and adds it to that publication's feed. Buttondown emails out any feed you connect to it.

```
posts/*/*.md ─► GitHub Action ─► GitHub Pages ─► atproto record
                                      └─► <publication>/rss.xml ─► Buttondown ─► inboxes
```

## Write a post

```sh
pnpm new notes "Title of the post"   # makes drafts/notes/title-of-the-post.md
vim drafts/notes/title-of-the-post.md
pnpm ready notes/title-of-the-post   # dates it and moves it to posts/notes/
pnpm dev                             # preview
git add posts && git commit -m "Post: title" && git push
```

**Pushing emails subscribers** if that publication's feed is connected to Buttondown, usually within about an hour.

- `drafts/` is not in git, because this repo is public. Drafts exist only on your machine.
- Never change a post's `rkey`: it ties the file to its record.
- Never rename a post, or move it to another publication, once it's published. That could email it again. The Action stops if you do.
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

## Add an ordinary page

Copy `src/pages/about.astro` and add a link in `src/layouts/Page.astro`. Ordinary pages have no record, feed item or email.

## Change a publication's name, description or icon

Edit `src/site.config.ts` or `public/icons/<publication>.png` (square, at least 256x256, under 1 MB). Push, then set the password as above and run `pnpm records --publication --write`. The Action doesn't do this part.

To add a publication, add it to the list in `src/site.config.ts` and run the same command **before** pushing. The Action stops if a publication has no record. Get a new `rkey` with `node -p 'require("@atcute/tid").now()'`. Don't change a publication's `slug` or `rkey` once it has posts.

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
