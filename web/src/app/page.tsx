export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6 py-16">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-blue-700">
        Base Sepolia · Testnet
      </p>
      <h1 className="text-5xl font-bold tracking-tight">NeoRemit</h1>
      <p className="max-w-xl text-lg leading-8 text-slate-600">
        A neobank simulation for the Pakistan remittance corridor. Bank
        deposits and PKR payouts are mocked; token minting, transfers, and
        cash-outs use real testnet transactions.
      </p>
    </main>
  );
}
