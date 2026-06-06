import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <span className="mb-3 text-sm font-semibold uppercase tracking-wide text-emerald-600">
        CashFlow Pilot
      </span>
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
        Un consultor financiero senior para tu PyME, en una conversación.
      </h1>
      <p className="mt-5 text-lg text-neutral-600">
        Subí tu último balance y conversá. La IA cuestiona tus supuestos contra los números
        reales y te da un veredicto claro de si tu negocio —o esa nueva línea que querés
        abrir— <strong>crea o destruye valor</strong>.
      </p>

      <div className="mt-8">
        <Link
          href="/simulacion"
          className="inline-flex items-center justify-center rounded-full bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          Iniciar simulación →
        </Link>
      </div>

      <div className="mt-16 grid gap-6 sm:grid-cols-3">
        <Feature
          title="Ancla de verdad"
          body="Partimos de tu balance auditado, no del dato erróneo del ERP."
        />
        <Feature
          title="Ping-pong de supuestos"
          body="La IA te repregunta: ¿seguro crecés 30% si el sector cayó?"
        />
        <Feature
          title="Veredicto duro"
          body="WACC, flujos, VPN y descalce de plazos. Verde, amarillo o rojo."
        />
      </div>

      <p className="mt-16 text-xs text-neutral-400">
        Lo que a un analista senior le toma dos semanas, acá lo resolvés en una charla.
      </p>
    </main>
  );
}

function Feature({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-neutral-200 p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-neutral-500">{body}</p>
    </div>
  );
}
