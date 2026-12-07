export default function Loading() {
  return (
    <main className="mx-auto max-w-3xl p-4" aria-busy="true">
      <p role="status" className="opacity-70">Loading packages…</p>
    </main>
  )
}