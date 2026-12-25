import Link from 'next/link';

export default function NotFound() {
  return (
    <main style={{ display: 'grid', justifyItems: 'start', gap: 20, padding: 'var(--gutter)' }}>
      <h1 style={{ fontSize: 'clamp(3.5rem, 13vw, 10rem)' }}>silêncio</h1>
      <p>Essa página não existe.</p>
      <Link href="/" className="enamel">
        Ver as músicas
      </Link>
    </main>
  );
}
