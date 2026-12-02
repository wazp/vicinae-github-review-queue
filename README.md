# GitHub Review Queue for Vicinae

A [Vicinae](https://vicinae.com) extension that lists the open pull requests where your review has been requested, across every repo you have access to.

Pairs with [GitHub Review Queue for GNOME](https://github.com/wazp/github-review-queue-gnome), which shows the count in the top bar and opens this command from its menu.

## Features

- **My Review Requests** command: open PRs with `review-requested:@me`, most recently updated first
- Each item shows repo, author, draft state, and diff size
- Detail view with branch, review decision, labels, and PR body
- Actions: open on GitHub, copy PR URL

## Requirements

- [Vicinae](https://vicinae.com)
- [GitHub CLI](https://cli.github.com/) at `/usr/bin/gh`, logged in (`gh auth login`). The extension never handles your token, `gh` does.

## Development

```bash
npm install
npm run dev     # run in Vicinae development mode
npm run build   # production build
npm run lint
```

## License

MIT
