import { ShoppingCart, Check } from 'lucide-react';
import type { PageId } from './Navbar';

interface Props {
  onNavigate: (page: PageId) => void;
}

const packs = [
  { robux: 100, price: 'Rp 15.000', bonus: null, best: false },
  { robux: 400, price: 'Rp 55.000', bonus: '+20 R$ bonus', best: false },
  { robux: 800, price: 'Rp 105.000', bonus: '+80 R$ bonus', best: true },
  { robux: 1700, price: 'Rp 210.000', bonus: '+250 R$ bonus', best: false },
];

export default function StorePage({ onNavigate }: Props) {
  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-light/40 bg-brand/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-brand-light">
            <ShoppingCart size={14} />
            TOP UP
          </span>
          <h1 className="mt-4 text-4xl font-extrabold text-white md:text-5xl">STORE</h1>
          <p className="mt-2 text-sm text-slate-400">
            Top up Robux cepat untuk kebutuhan proyekmu. Pembayaran melalui admin komunitas.
          </p>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {packs.map((p) => (
            <div
              key={p.robux}
              className={`tool-card relative flex flex-col items-center rounded-2xl border p-7 text-center ${
                p.best ? 'border-violet-300 bg-violet-100/60' : 'border-white/70 bg-white/50'
              }`}
            >
              {p.best && (
                <span className="absolute -top-3 rounded-full bg-brand px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white">
                  Terlaris
                </span>
              )}
              <p className="text-4xl font-black text-white">{p.robux.toLocaleString('id-ID')}</p>
              <p className="text-xs font-bold uppercase tracking-widest text-violet-800">R$</p>
              {p.bonus && (
                <p className="mt-2 rounded-full bg-violet-200/80 px-3 py-1 text-xs font-semibold text-violet-900">
                  {p.bonus}
                </p>
              )}
              <p className="mt-4 text-lg font-bold text-slate-800">{p.price}</p>
              <button
                onClick={() => onNavigate('supporter')}
                className="btn btn-primary mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold"
              >
                <Check size={16} />
                PESAN
              </button>
            </div>
          ))}
        </div>

        <p className="mt-10 text-center text-xs font-medium text-slate-700">
          Transaksi diproses manual oleh admin LJE90S STUDIO. Order akan dikonfirmasi di Discord
          komunitas.
        </p>
      </div>
    </div>
  );
}
