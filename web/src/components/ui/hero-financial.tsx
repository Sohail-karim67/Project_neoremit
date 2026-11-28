'use client'
import React from 'react'
import { ChevronRight, ArrowLeftRight } from 'lucide-react'
import { TimelineAnimation } from '@/components/ui/hero-financial-utils/timeline-animation'
import { useMediaQuery } from '@/components/ui/hero-financial-utils/use-media-query'
import MotionDrawer from '@/components/ui/hero-financial-utils/motion-drawer'

type FeeEstimate = {
  neoRemitFeeUsd: string
  traditionalCostRangeUsd: { low: string; high: string }
  disclaimer: string
}

function parseCents(value: string): bigint | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return null
  const [whole, fraction = ''] = value.trim().split('.')
  const cents = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, '0'))
  return cents > BigInt(0) ? cents : null
}

function formatCents(value: bigint): string {
  const whole = value / BigInt(100)
  const fraction = (value % BigInt(100)).toString().padStart(2, '0')
  return `$${new Intl.NumberFormat('en-US').format(whole)}.${fraction}`
}

export const HeroFinancial = () => {
  const timelineRef = React.useRef<HTMLDivElement>(null)
  const isMobile = useMediaQuery('(max-width: 768px)')
  const [sendAmount, setSendAmount] = React.useState('200')
  const [fxRate, setFxRate] = React.useState('280')
  const [feeEstimate, setFeeEstimate] = React.useState<FeeEstimate | null>(null)

  React.useEffect(() => {
    fetch('/api/fx-rate')
      .then(async (response) => {
        if (!response.ok) return
        const data = await response.json()
        if (/^\d+$/.test(String(data.fxRate)) && BigInt(data.fxRate) > BigInt(0)) setFxRate(String(data.fxRate))
      })
      .catch(() => {})
  }, [])

  const amountCents = parseCents(sendAmount)

  React.useEffect(() => {
    if (amountCents === null) {
      setFeeEstimate(null)
      return
    }
    const controller = new AbortController()
    fetch(`/api/fees?amount=${encodeURIComponent(sendAmount.trim())}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Unable to estimate fees')
        setFeeEstimate(await response.json())
      })
      .catch(() => {
        if (!controller.signal.aborted) setFeeEstimate(null)
      })
    return () => controller.abort()
  }, [sendAmount, amountCents])

  const feeCents = feeEstimate ? parseCents(feeEstimate.neoRemitFeeUsd) ?? BigInt(0) : BigInt(0)
  const pkrReceived = amountCents === null
    ? BigInt(0)
    : ((amountCents > feeCents ? amountCents - feeCents : BigInt(0)) * BigInt(fxRate)) / BigInt(100)
  const formattedPkr = new Intl.NumberFormat('en-PK').format(pkrReceived)

  return (
    <main>
    <section
      ref={timelineRef}
      className="min-h-screen bg-[#f7f9fc] text-[#1e293b] relative overflow-hidden flex flex-col items-center"
    >
      <svg
        width="358"
        height="483"
        viewBox="0 0 358 483"
        className="absolute top-0 z-1 left-0"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g filter="url(#filter0_f_0_1)">
          <rect
            x="-86.9961"
            y="-33.114"
            width="72"
            height="541"
            rx="36"
            transform="rotate(-30.8182 -86.9961 -33.114)"
            fill="url(#paint0_linear_0_1)"
          />
        </g>
        <g filter="url(#filter1_f_0_1)">
          <rect
            x="-17"
            y="-135.113"
            width="50.0937"
            height="541"
            rx="25.0469"
            transform="rotate(-30.8182 -17 -135.113)"
            fill="url(#paint1_linear_0_1)"
          />
        </g>
        <defs>
          <filter
            id="filter0_f_0_1"
            x="-137.641"
            y="-120.646"
            width="440.285"
            height="602.787"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feFlood floodOpacity="0" result="BackgroundImageFix" />
            <feBlend
              mode="normal"
              in="SourceGraphic"
              in2="BackgroundImageFix"
              result="shape"
            />
            <feGaussianBlur
              stdDeviation="32"
              result="effect1_foregroundBlur_0_1"
            />
          </filter>
          <filter
            id="filter1_f_0_1"
            x="-71.707"
            y="-215.486"
            width="429.598"
            height="599.69"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feFlood floodOpacity="0" result="BackgroundImageFix" />
            <feBlend
              mode="normal"
              in="SourceGraphic"
              in2="BackgroundImageFix"
              result="shape"
            />
            <feGaussianBlur
              stdDeviation="32"
              result="effect1_foregroundBlur_0_1"
            />
          </filter>
          <linearGradient
            id="paint0_linear_0_1"
            x1="-50.9961"
            y1="-33.114"
            x2="-50.9961"
            y2="507.886"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#91bbfb" />
            <stop offset="1" stopColor="#E6F1FF" />
          </linearGradient>
          <linearGradient
            id="paint1_linear_0_1"
            x1="8.04686"
            y1="-135.113"
            x2="8.04686"
            y2="405.887"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#8dbafd" />
            <stop offset="1" stopColor="#c1d9f8" />
          </linearGradient>
        </defs>
      </svg>

      <TimelineAnimation
        timelineRef={timelineRef}
        animationNum={5}
        className="absolute top-0 left-0 w-full h-[600px] bg-linear-to-b from-blue-50 via-blue-100 to-transparent opacity-100"
      />
      {isMobile && (
        <div className="flex gap-4 justify-between items-center px-5 w-full pt-4">
          <MotionDrawer
            direction="left"
            width={300}
            backgroundColor={'#ffffff'}
            clsBtnClassName="bg-neutral-800 border-r border-neutral-900 text-white"
            contentClassName="bg-white border-r border-neutral-200 text-black"
            btnClassName="bg-white text-black relative w-fit p-2 left-0 top-0 rounded-full shadow-xs border border-neutral-200"
          >
            <nav className="space-y-4 ">
              <div className="flex items-center gap-2 text-black">
                <ArrowLeftRight className="h-7 w-7 text-blue-600" />
                <span>NeoRemit</span>
              </div>
              <a href="#" className="block p-2 hover:bg-neutral-200 hover:text-black rounded-sm">Home</a>
              <a href="#how-it-works" className="block p-2 hover:bg-neutral-200 hover:text-black rounded-sm">How it works</a>
              <a href="#fees" className="block p-2 hover:bg-neutral-200 hover:text-black rounded-sm">Fees</a>
              <a href="#proof-of-reserves" className="block p-2 hover:bg-neutral-200 hover:text-black rounded-sm">Proof of reserves</a>
              <a href="#pricing" className="block p-2 hover:bg-neutral-200 hover:text-black rounded-sm">Pricing</a>
            </nav>
          </MotionDrawer>
          <a href="/register" className="bg-neutral-900 text-white px-3 py-3 relative z-2 flex gap-1 items-center rounded-xl font-bold text-sm hover:bg-black transition shadow-[inset_2px_2px_5px_0px_rgba(0,0,0,0.5),inset_-2px_-2px_6px_1px_rgba(80,78,78,0.5)]">
            Get Started <ChevronRight size={20} />
          </a>
        </div>
      )}
      {!isMobile && (
        <header className="relative z-10 w-full max-w-7xl mx-auto p-2 mt-4">
          <TimelineAnimation
            animationNum={1}
            timelineRef={timelineRef}
            className="bg-white/80 backdrop-blur-xl p-2 rounded-xl border border-white shadow-sm flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="h-8 w-8 text-blue-600" />
              <span className="text-xl font-bold tracking-tight text-slate-900">NeoRemit</span>
            </div>
            <nav className="hidden md:flex items-center gap-10 text-sm font-semibold text-neutral-500">
              <a href="#" className="hover:text-[#3b82f6] transition">Home</a>
              <a href="#how-it-works" className="hover:text-[#3b82f6] transition">How it works</a>
              <a href="#fees" className="hover:text-[#3b82f6] transition">Fees</a>
              <a href="#proof-of-reserves" className="hover:text-[#3b82f6] transition">Proof of reserves</a>
              <a href="#pricing" className="hover:text-[#3b82f6] transition">Pricing</a>
            </nav>
            <a href="/register" className="bg-neutral-900 text-white px-3 py-3 flex gap-1 items-center rounded-xl font-bold text-sm hover:bg-black transition shadow-[inset_2px_2px_5px_0px_rgba(0,0,0,0.5),inset_-2px_-2px_6px_1px_rgba(80,78,78,0.5)]">
              Get Started <ChevronRight size={20} />
            </a>
          </TimelineAnimation>
        </header>
      )}
      <div className="relative z-10 text-center pt-24 pb-16 px-4 flex flex-col gap-6">
        <h1 className="sm:text-6xl text-5xl md:text-8xl font-medium tracking-tight text-neutral-900 max-w-6xl">
          Send money home. <br /> Instantly.
        </h1>

        <TimelineAnimation
          as="p"
          animationNum={3}
          timelineRef={timelineRef}
          className="text-xl md:text-2xl text-neutral-500 font-medium max-w-3xl mx-auto leading-relaxed px-4"
        >
          Move money to your family in Pakistan in seconds, with near-zero
          fees. No crypto knowledge needed.
        </TimelineAnimation>

        <div className="flex gap-4 justify-center">
          <a
            href="/register"
            className="px-4 bg-linear-to-br from-blue-500 via-blue-400 to-blue-200 text-white text-xl rounded-lg shadow-sm transition py-2.5 border border-blue-300"
          >
            Get Started
          </a>
          <a
            href="#how-it-works"
            className="px-4 bg-linear-to-br from-neutral-50 via-neutral-100 to-neutral-300 text-black text-xl rounded-lg shadow-sm transition py-2.5 border border-neutral-300"
          >
            See how it works
          </a>
        </div>
      </div>
    </section>
    <section id="how-it-works" className="bg-white px-4 py-20">
      <div className="mx-auto max-w-6xl">
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">Simple by design</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">How it works</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            ['01', 'Create your account', 'Set up your NeoRemit account and demo wallet in a few steps.'],
            ['02', 'Add or send funds', 'Choose a recipient and review the amount, fee, and exchange rate.'],
            ['03', 'Track delivery', 'Follow each transfer from your activity and transaction receipt.'],
          ].map(([number, title, description]) => (
            <article key={number} className="rounded-2xl border border-slate-200 p-6">
              <span className="text-sm font-bold text-blue-600">{number}</span>
              <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
    <section id="fees" className="bg-[#f7f9fc] px-4 py-20">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1fr_0.8fr] md:items-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">Know the cost upfront</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">A clearer way to send</h2>
          <p className="mt-3 max-w-xl text-slate-600">See an estimate before you confirm. The demo charges a 1% fee; traditional provider costs shown are broad estimates, not live quotes.</p>
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
            <label className="block text-sm font-medium text-slate-700">
              You send (USD)
              <input
                type="text"
                inputMode="decimal"
                value={sendAmount}
                onChange={(event) => setSendAmount(event.target.value)}
                className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-3 text-lg"
              />
            </label>
            <div className="mt-4 flex justify-between text-sm"><span className="text-slate-500">NeoRemit fee estimate</span><span>{feeEstimate ? formatCents(feeCents) : '—'}</span></div>
            <div className="mt-2 flex justify-between font-semibold"><span>Family receives (estimate)</span><span>PKR {formattedPkr}</span></div>
            <p className="mt-2 text-xs text-slate-400">Rate: PKR {fxRate} per USD. This demo estimate may differ from a final transfer quote.</p>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h3 className="font-semibold text-slate-900">Typical cost comparison</h3>
          <div className="mt-5 space-y-4 text-sm">
            <div className="flex justify-between"><span className="text-slate-600">NeoRemit demo fee</span><span className="font-semibold">{feeEstimate ? formatCents(feeCents) : '—'}</span></div>
            <div className="flex justify-between"><span className="text-slate-600">Traditional provider estimates</span><span className="font-semibold">{feeEstimate ? `${formatCents(parseCents(feeEstimate.traditionalCostRangeUsd.low) ?? BigInt(0))}–${formatCents(parseCents(feeEstimate.traditionalCostRangeUsd.high) ?? BigInt(0))}` : '—'}</span></div>
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-400">{feeEstimate?.disclaimer ?? 'Illustrative estimates based on common remittance fee and FX-spread assumptions.'}</p>
        </div>
      </div>
    </section>
    <section id="proof-of-reserves" className="bg-white px-4 py-20">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 rounded-3xl bg-blue-50 p-8 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">Transparency</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">Explore demo reserves</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">NeoRemit is a hackathon simulation. Reserve entries show demo accounting activity and are not proof of real assets or customer funds.</p>
        </div>
        <a href="/reserves" className="shrink-0 rounded-xl bg-blue-600 px-5 py-3 text-center font-semibold text-white hover:bg-blue-700">View reserves</a>
      </div>
    </section>
    <section id="pricing" className="bg-[#f7f9fc] px-4 py-20">
      <div className="mx-auto max-w-6xl text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">Straightforward pricing</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">One clear demo fee</h2>
        <p className="mx-auto mt-3 max-w-2xl text-slate-600">This simulation applies a 1% fee to demo deposits. Transfer and cash-out costs, if any, are shown for review before confirmation. No subscription is required.</p>
        <a href="/register" className="mt-6 inline-flex rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700">Get started</a>
      </div>
    </section>
    <footer className="border-t border-slate-200 bg-white px-4 py-8 text-sm text-slate-500">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="font-semibold text-slate-800">NeoRemit</span>
        <span>Hackathon demonstration — simulated money, not a financial service.</span>
        <nav className="flex gap-4"><a href="#how-it-works">How it works</a><a href="#fees">Fees</a><a href="/reserves">Reserves</a></nav>
      </div>
    </footer>
    </main>
  )
}

export default HeroFinancial
