import Link from 'next/link';

const MENU = [
  { href: '/setup', icon: '▶️', label: 'Mulai Asesmen Baru', style: 'bg-blue-600 hover:bg-blue-700' },
  { href: '/history', icon: '📋', label: 'Lihat Riwayat', style: 'bg-slate-700 hover:bg-slate-600' },
  { href: '/calibration', icon: '📏', label: 'Kalibrasi', style: 'bg-slate-700 hover:bg-slate-600' },
  { href: '/settings', icon: '⚙️', label: 'Pengaturan', style: 'bg-slate-700 hover:bg-slate-600' },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-900 text-white p-6 flex flex-col items-center justify-center">
      <div className="w-full max-w-md text-center mb-10">
        <h1 className="text-2xl font-bold">Ergonomi Camera AI Assessment</h1>
        <p className="text-slate-400 mt-1">Deteksi pose real-time &amp; analisis risiko ergonomi</p>
      </div>
      <div className="w-full max-w-md grid grid-cols-1 gap-4">
        {MENU.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`${item.style} rounded-lg p-4 flex items-center gap-3 text-lg font-semibold transition-colors`}
          >
            <span className="text-2xl">{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
