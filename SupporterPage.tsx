import { Crown, Check, Heart } from 'lucide-react';

const tiers = [
  {
    name: 'Member',
    price: 'Gratis',
    perks: ['Akses semua tools dasar', 'Music Approved', 'AI Assistant', 'Kalkulator Robux'],
  },
  {
    name: 'Creator',
    price: 'Rp 25.000/bln',
    perks: [
      'Semua fitur Member',
      'Badge kreator di profil',
      'Prioritas antrean Music Approved',
      'Akses channel Discord kreator',
    ],
  },
  {
    name: 'Legend',
    price: 'Rp 75.000/bln',
    perks: [
      'Semua fitur Creator',
      'Konten eksklusif tiap bulan',
      'Nama di hall of fame',
      'Vote fitur tools berikutnya',
    ],
  },
];

export default function SupporterPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-light/40 bg-brand/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-brand-light">
            <Crown size={14} />
            SUPPORTER
          </span>
          <h1 className="mt-4 text-4xl font-extrabold text-white md:text-5xl">
            Dukung Komunitas
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
            Supporter membantu server tetap hidup dan tools terus berkembang.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {tiers.map((t, i) => (
            <div
              key={t.name}
              className={`tool-card relative flex flex-col rounded-2xl border p-8 ${
                i === 1
                  ? 'border-violet-300 bg-violet-100/60 shadow-2xl shadow-violet-900/15'
                  : 'border-white/70 bg-white/50'
              }`}
            >
              {i === 1 && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white">
                  Paling Populer
                </span>
              )}
              <h2 className="text-center text-lg font-black uppercase tracking-widest text-white">
                {t.name}
              </h2>
              <p className="mt-2 text-center text-2xl font-extrabold text-violet-800">
                {t.price}
              </p>
              <ul className="mt-6 flex-1 space-y-3">
                {t.perks.map((p) => (
                  <li key={p} className="flex items-start gap-2 text-sm text-slate-700">
                    <Check size={16} className="mt-0.5 shrink-0 text-brand-light" />
                    {p}
                  </li>
                ))}
              </ul>
              <button className="btn btn-primary mt-8 flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold">
                <Heart size={16} />
                JADI SUPPORTER
              </button>
            </div>
          ))}
        </div>

        <p className="mt-10 text-center text-xs font-medium text-slate-700">
          Pembayaran supporter akan segera diaktifkan. Hubungi admin untuk pendaftaran manual.
        </p>
      </div>
    </div>
  );
}
