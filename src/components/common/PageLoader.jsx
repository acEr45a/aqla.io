import AqlaLogo from "@/components/AqlaLogo";

export default function PageLoader({ inline = false, label = "Loading page…" }) {
  return (
    <div role="status" aria-atomic="true" className={inline
      ? "grid min-h-[calc(100svh-6rem)] place-items-center p-6 md:min-h-[calc(100svh-2.5rem)]"
      : "fixed inset-0 z-50 grid place-items-center bg-background p-6"}>
      <div className="aqla-wait flex flex-col items-center text-center">
        <div aria-hidden="true" className="flex items-center gap-4">
          <span className="aqla-filament" />
          <AqlaLogo showWordmark={!inline} />
          <span className="aqla-filament rotate-180" />
        </div>
        <span className="mt-4 text-sm text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}
