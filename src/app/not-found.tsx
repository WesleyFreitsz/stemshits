import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="notice">
      <h1>silêncio</h1>
      <p>Essa página não existe.</p>
      <Link href="/" className="enamel">
        Ver os pacotes
      </Link>
    </main>
  );
}
