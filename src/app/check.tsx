export function Check({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="var(--done)" />
      <path d="M6.2 12.6l3.9 3.9 7.7-8.6" fill="none" stroke="#fffaf0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
