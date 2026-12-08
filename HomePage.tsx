import { Users, Gamepad2, Music, Zap, ArrowRight, Wrench, Crown } from 'lucide-react';
import Logo3D from '@/components/Logo3D';
import type { PageId } from '@/components/Navbar';
import { useAuth } from '@/context/AuthContext';

interface HomePageProps {
  onNavigate: (page: PageId) => void;
}

const stats = [
  { icon: Users, value: '12K+', label: 'Anggota Komunitas' },
  { icon: Gamepad2, value: '350+', label: 'Proyek Roblox' },
  { icon: Music, value: '4.8K', label: 'Track Approved' },
  { icon: Zap, value: '24/7', label: 'Server Aktif' },
];

export default function HomePage({ onNavigate }: HomePageProps) {
  const { user } = useAuth();

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute -top-48 left-1/2 h-[30rem] w-[46rem] -translate-x-1/2 rounded-full bg-brand/25 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-brand-light/10 blur-3xl" />
        <div className="relative mx-auto flex max-w-5xl flex-col items-center px-4 py-20 text-center md:py-28">
          <Logo3D size={140} />
          <h1 className="text-gradient-animated mt-10 text-6xl font-black leading-none tracking-tight md:text-8xl">
            LJE90STUDIO
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-slate-300 md:text-lg">
            Komunitas Roblox LJE90S STUDIO. Kumpulan tools kreatif, musik approved, dan
            teman se-crew untuk membawa karyamu melampaui batas.
          </p>
          <div className="mt-10 flex w-full flex-col items-center justify-center gap-4 sm:w-auto sm:flex-row">
            <button
              onClick={() => onNavigate(user ? 'tools' : 'auth')}
              className="btn btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-8 py-4 text-sm font-bold sm:w-auto"
            >
              <Users size={18} />
              GABUNG KOMUNITAS
            </button>
            <button
              onClick={() => onNavigate('tools')}
              className="btn btn-ghost flex w-full items-center justify-center gap-2 rounded-xl px-8 py-4 text-sm font-bold sm:w-auto"
            >
              <Wrench size={18} />
              JELAJAHI TOOLS
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="border-y border-white/10 bg-white/[0.02]">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-8 px-4 py-12 md:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="text-center">
              <s.icon className="mx-auto text-brand-light" size={24} />
              <p className="mt-2 text-3xl font-extrabold text-white">{s.value}</p>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {s.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Highlights */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <h2 className="text-center text-3xl font-extrabold text-white md:text-4xl">
          Kenapa LJE90S STUDIO?
        </h2>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: Wrench,
              title: '30+ Tools Kreator',
              desc: 'Dari Lua Cleaner sampai Music Approved, semua tools yang kamu butuhkan ada di satu tempat.',
            },
            {
              icon: Music,
              title: 'Music Approved',
              desc: 'Unggah MP3/WAV, atur kecepatan dan amplifikasi, lalu ekspor ke WAV siap pakai di Roblox.',
            },
            {
              icon: Crown,
              title: 'Dukung Kreator',
              desc: 'Jadi supporter dan dapatkan akses prioritas, badge eksklusif, dan top up Robux mudah.',
            },
          ].map((f) => (
            <div
              key={f.title}
              className="tool-card rounded-2xl border border-white/10 bg-white/[0.03] p-8"
            >
              <span className="tool-icon flex h-12 w-12 items-center justify-center rounded-xl bg-brand text-white">
                <f.icon size={24} />
              </span>
              <h3 className="mt-5 text-lg font-bold text-white">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-white/10 py-8">
        <p className="text-center text-sm text-slate-500">
          &copy; {new Date().getFullYear()} LJE90S STUDIO. Komunitas Roblox.
        </p>
      </footer>
    </div>
  );
}
