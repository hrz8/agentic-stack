import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/components')({
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="page-wrap px-4 pb-8 pt-14">
      <h1 className="display-title mb-8 text-3xl font-bold text-[var(--sea-ink)] sm:text-4xl">
        Tailwind Components
      </h1>

      {/* Buttons */}
      <section className="island-shell mb-6 rounded-2xl p-6">
        <p className="island-kicker mb-3">Buttons</p>
        <div className="flex flex-wrap gap-3">
          <button className="rounded-full bg-[var(--lagoon)] px-5 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:opacity-90">
            Primary
          </button>
          <button className="rounded-full border border-[var(--line)] bg-[var(--surface-strong)] px-5 py-2.5 text-sm font-semibold text-[var(--sea-ink)] transition hover:-translate-y-0.5">
            Secondary
          </button>
          <button className="rounded-full border border-[rgba(50,143,151,0.3)] bg-[rgba(79,184,178,0.14)] px-5 py-2.5 text-sm font-semibold text-[var(--lagoon-deep)] transition hover:-translate-y-0.5 hover:bg-[rgba(79,184,178,0.24)]">
            Ghost
          </button>
          <button className="rounded-full bg-red-500/90 px-5 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-red-600">
            Danger
          </button>
          <button className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-5 py-2.5 text-sm font-semibold text-[var(--sea-ink-soft)] opacity-50 cursor-not-allowed" disabled>
            Disabled
          </button>
        </div>
      </section>

      {/* Badges */}
      <section className="island-shell mb-6 rounded-2xl p-6">
        <p className="island-kicker mb-3">Badges</p>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full bg-[var(--lagoon)] px-3 py-1 text-xs font-semibold text-white">Default</span>
          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-800">Success</span>
          <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-semibold text-yellow-800">Warning</span>
          <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">Error</span>
          <span className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--sea-ink-soft)]">Outline</span>
        </div>
      </section>

      {/* Form Inputs */}
      <section className="island-shell mb-6 rounded-2xl p-6">
        <p className="island-kicker mb-3">Form Inputs</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[var(--sea-ink)]">Text Input</label>
            <input
              type="text"
              placeholder="Enter text..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-4 py-2.5 text-sm text-[var(--sea-ink)] placeholder:text-[var(--sea-ink-soft)] outline-none transition focus:border-[var(--lagoon)] focus:ring-2 focus:ring-[rgba(79,184,178,0.2)]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[var(--sea-ink)]">Select</label>
            <select className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-4 py-2.5 text-sm text-[var(--sea-ink)] outline-none transition focus:border-[var(--lagoon)] focus:ring-2 focus:ring-[rgba(79,184,178,0.2)]">
              <option>Option 1</option>
              <option>Option 2</option>
              <option>Option 3</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-semibold text-[var(--sea-ink)]">Textarea</label>
            <textarea
              rows={3}
              placeholder="Write something..."
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-4 py-2.5 text-sm text-[var(--sea-ink)] placeholder:text-[var(--sea-ink-soft)] outline-none transition focus:border-[var(--lagoon)] focus:ring-2 focus:ring-[rgba(79,184,178,0.2)]"
            />
          </div>
        </div>
      </section>

      {/* Cards */}
      <section className="mb-6">
        <p className="island-kicker mb-3">Cards</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {['Alpha', 'Beta', 'Gamma'].map((name, i) => (
            <article
              key={name}
              className="island-shell feature-card rounded-2xl p-5"
            >
              <div className="mb-3 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[rgba(79,184,178,0.14)] text-sm font-bold text-[var(--lagoon-deep)]">
                  {i + 1}
                </span>
                <h3 className="m-0 text-base font-semibold text-[var(--sea-ink)]">{name}</h3>
              </div>
              <p className="m-0 text-sm text-[var(--sea-ink-soft)]">
                A sample card component with icon, title, and description text.
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Alert / Notice */}
      <section className="island-shell mb-6 rounded-2xl p-6">
        <p className="island-kicker mb-3">Alerts</p>
        <div className="space-y-3">
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            <strong>Info:</strong> This is an informational alert.
          </div>
          <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            <strong>Success:</strong> Operation completed successfully.
          </div>
          <div className="rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
            <strong>Warning:</strong> Please review before proceeding.
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <strong>Error:</strong> Something went wrong.
          </div>
        </div>
      </section>
    </main>
  );
}
