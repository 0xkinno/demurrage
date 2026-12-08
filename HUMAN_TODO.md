# Human to-do

Only the items that need you. Done items are listed at the bottom.

## 1. GitHub Actions secrets for the crank (steps)

The crank workflow (`.github/workflows/crank.yml`) runs every 30 minutes on devnet. It refreshes the index mirror and settles expired windows. It needs four secrets. You already added the two RPC ones.

Where: repository `0xkinno/demurrage` > Settings > Secrets and variables > Actions > New repository secret.

| Secret name | Value | Where the value comes from |
| --- | --- | --- |
| `RPC_DEVNET` | devnet RPC URL | added |
| `RPC_MAINNET` | mainnet RPC URL | added |
| `CRANK_KEYPAIR_JSON` | the full JSON array inside `keys/crank.json` | the file `CRANK_KEYPAIR` points to in `.env.local` |
| `RECORDER_KEYPAIR_JSON` | the full JSON array inside `keys/recorder.json` | the file `RECORDER_KEYPAIR` points to in `.env.local` |

The recorder key and the key in `.env.local` are the same key. `.env.local` only stores the file path, the secret needs the file's contents. Both arrays were sent to you in chat. Paste each one as a single line, including the square brackets.

Both are throwaway devnet keys holding about 0.1 SOL each.

## 2. Branch protection

Settings > Branches > Add rule for `main` > tick "Require status checks to pass" > add `Block Claude attribution`.

## 3. Video and voiceover

Script outline is in `SUBMISSION_SOLANA.md`.

## 4. Submit the form

Before Tue 8 Dec 2026, 4pm ET (9pm WAT).

## Done

- GitHub repository pushed, Vercel project deployed at https://demurrage-tau.vercel.app
- Devnet program deployed and funded, rehearsal windows settled
