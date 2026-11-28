# NeoRemit

> **Simulation notice:** NeoRemit is a hackathon demonstration, not a real
> money service or a claim of available customer funds. Deposits, remittances,
> PKR bank payouts, and reserve balances are simulated. The Base Sepolia
> blockchain interactions are testnet transactions only.

## Problem

Sending money to Pakistan can be slow, costly, and difficult to track. Typical
remittance flows may combine transfer fees, exchange-rate spreads, intermediaries,
and delayed settlement.

## Solution

NeoRemit demonstrates a faster remittance experience:

- Users create a custodial demo wallet.
- A simulated bank deposit creates a positive reserve entry.
- Mock USDC is minted to the user's custodial wallet.
- Users can transfer instantly to another NeoRemit account.
- Cash-outs burn the mock USDC after simulated Pakistani bank processing.
- Users can view fees, transaction history, transfer rules, and reserve entries.

## Architecture

```mermaid
flowchart LR
    Sender[Sender / Dubai Employer] -->|Simulated deposit| Web[Next.js App]
    Web --> DB[(PostgreSQL / Prisma)]
    Web --> Auth[JWT Session & Custodial Wallet]
    Web --> Issuer[Backend Issuer Account]
    Issuer -->|Mint 6-decimal Mock USDC| Chain[Base Sepolia]
    Chain --> Vault[Cashout Vault]
    Web -->|Transfer| Recipient[Recipient / Pakistan]
    Recipient -->|Cash-out request| Vault
    Vault --> Operator[Operator Script]
    Operator -->|Simulate PKR payout| Bank[Mock Pakistani Bank]
    Operator -->|Complete & burn USDC| Chain
```

## Stablecoin and reserve model

Mock USDC uses six decimals. A USD deposit is converted to integer base units,
minus a 1% platform fee in the demo, and the remaining amount is minted through
the backend issuer role.

Each mint is recorded as a positive `ReserveEntry`, representing a simulated
reserve corresponding to the deposited funds. A completed cash-out is recorded
as a negative reserve entry and its Mock USDC is burned by the vault.

This is a demonstration of the accounting and on-chain flow. It does not prove
that real bank deposits or genuine assets back the testnet token.

## Real vs. simulated

| Area | In this demo |
|---|---|
| Web app and API | Real Next.js and PostgreSQL/Prisma implementation |
| Authentication | Real bcrypt passwords and signed HTTP-only JWT session cookies |
| Custodial wallet | Real generated Ethereum keys, AES-encrypted locally |
| Token and transfer contracts | Real Solidity contracts deployed on Base Sepolia |
| Bank deposit | Simulated |
| FX price | Optional live fetch, with fixed 280 PKR/USD fallback |
| PKR payout | Simulated HBL/Meezan/UBL-style bank processing |
| Gas and network | Real Base Sepolia testnet gas behavior |
| Reserve backing | Simulated accounting only |

## Setup

Requirements:

- Node.js 22 or newer
- npm

Install and configure:

```bash
npm install
cp web/.env.example web/.env
cp contracts/.env.example contracts/.env
```

Set at least `DATABASE_URL`, `JWT_SECRET`, `WALLET_ENC_KEY`, and the relevant
RPC, contract, issuer, relayer, and operator variables.

Run migrations and generate the Prisma client:

```bash
npm run db:migrate --workspace web
npm run db:generate --workspace web
```

Start the web app:

```bash
npm run dev
```

Compile and test contracts:

```bash
npm run compile --workspace contracts
npm run test --workspace contracts
```

Seed demo users:

```bash
npm run demo:seed
```

Demo accounts:

- Ali (Dubai): `ali@demo.neoremit` / `AliDemo123!`
- Ayesha (Gilgit): `ayesha@demo.neoremit` / `AyeshaDemo123!`

## Demo script

The following is a 3-minute click-by-click demo:

1. **Deposit (0:00-0:35)**: sign in as Ali, open `/dashboard`, and use the demo
   deposit flow. Show the $500 deposit and positive reserve entry.
2. **Instant transfer (0:35-1:10)**: open `/send`, enter
   `ayesha@demo.neoremit`, send $25, and show the recipient and transaction
   history.
3. **Fee comparison (1:10-1:35)**: enter $100 on `/send`. Show the estimated
   NeoRemit cost versus the illustrative traditional-provider range.
4. **Cash-out (1:35-2:15)**: open `/cashout`, enter $50, select HBL, and enter
   `PK36HABB0012345678901234567`. Submit and show Requested -> Processing ->
   Completed.
5. **Proof of reserves (2:15-2:40)**: open `/reserves` and explain the positive
   and negative reserve entries.
6. **Rule or anomaly alert (2:40-3:00)**: open `/rules`, show the scheduled rule,
   and explain that a transfer is allowed only during the configured window.

## Path to production

A production remittance service would require regulatory and operational
partners. Issuance of redeemable stablecoins and PKR payouts would go through
licensed regulated partners: a licensed issuer or banking partner to hold and
manage reserves and an approved Pakistani payout partner or financial
institution to execute and settle PKR bank transfers.

Before production:

- Obtain required licenses and compliance approvals.
- Complete KYC, AML, sanctions, and fraud controls.
- Use independently audited contracts and custody systems.
- Hold and attest real reserves through a regulated issuer.
- Integrate licensed PKR payout partners, reconciliations, and refunds.
- Add monitoring, incident response, key management, and regulatory reporting.
