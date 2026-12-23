# Harrier

**Every move. On your terms.**

[![Live site](https://img.shields.io/badge/live-harrier.live-blue)](https://harrier.live)

**Chain:** Solana mainnet  
**Contract address:** `· · · · ·` (not announced yet)

## Overview

Harrier is building rules-based and AI trading agents for the Solana token market. This repository holds the public website, including a live board of boosted Solana tokens. The agents themselves are not part of it and are not yet released.

## Features

- Contract slot at the top of the page: inert until an address is published, then click-to-copy
- Market Board with the Harrier row pinned above the most boosted Solana tokens, plus a ticker
- Data from DexScreener, polled every minute and paused while the tab is hidden
- Motion that switches off under `prefers-reduced-motion`
- Static output with no runtime dependencies

## Development

```sh
npm run build     # writes dist/, checks both contract branches
npm run preview   # serves dist/ on localhost:4173
```

External facts (contract, social links, data sources) live in `src/register.js`. A record renders live only when its `state` is `stated`.

## Links

- Website: https://harrier.live
- X: not open yet
- GitHub: not open yet
- [Whitepaper](docs/whitepaper.md)
- [License](LICENSE)
