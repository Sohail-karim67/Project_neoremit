# NeoRemit

NeoRemit is a Base Sepolia remittance demo for the Pakistan corridor.

## Demo script

Prepare once:

1. Start the app with `npm run dev --workspace web`.
2. Set `WALLET_ENC_KEY` and `DATABASE_URL` for the local web environment.
3. Run `npm run demo:seed`.
4. Open `http://localhost:3000/login`.

Three-minute walkthrough:

1. **Sign in as Ali (0:00-0:20)**: log in with `ali@demo.neoremit` and `AliDemo123!`. Open `/dashboard` and point out Ali's $500 demo deposit balance.
2. **Show instant transfer (0:20-0:55)**: open **Send**, enter `ayesha@demo.neoremit` as the recipient, enter `25`, and submit. Open `/insights` and confirm the outgoing and incoming activity.
3. **Compare fees (0:55-1:20)**: return to **Send**, enter `100`, and show the live estimate. Explain that the traditional comparison is an illustrative 4–7% cost plus a worse FX spread.
4. **Request a cash-out (1:20-2:05)**: open **Cash out**, enter `50`, select or type `HBL`, and enter a Pakistani IBAN such as `PK36HABB0012345678901234567`. Submit, then show the Requested, Processing, and Completed status progression.
5. **Proof of reserves (2:05-2:35)**: open **Proof of reserves** and explain that the positive reserve entry represents the demo backing for Ali's deposit.
6. **Rule control (2:35-3:00)**: open **Rules**, show the active scheduled rule, and explain that it permits transfers only during the configured UTC window. If time remains, add or adjust a daily limit.
