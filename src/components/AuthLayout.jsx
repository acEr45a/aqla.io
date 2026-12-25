import React, { useRef, useState, useEffect, lazy, Suspense } from "react";
import AqlaLogo from "@/components/AqlaLogo";
import { useLocoScroll } from "@/lib/LocoScrollProvider";

const AuthBrainPanel = lazy(() => import("@/components/auth/AuthBrainPanel"));

function StaticPanel() {
  return (
    <div
      className="grid h-full place-items-center overflow-hidden"
      style={{ background: "radial-gradient(ellipse at 40% 50%, var(--aqla-slate), var(--aqla-graphite) 70%)" }}
    >
      <div className="relative grid place-items-center w-2/3 aspect-square rounded-full border border-primary/10">
        <div className="absolute inset-[12%] rounded-full border border-primary/15" />
        <div className="absolute inset-[24%] rounded-full border border-primary/20" />
        <AqlaLogo className="text-foreground" />
      </div>
    </div>
  );
}

class DecorationBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <StaticPanel /> : this.props.children;
  }
}

function supportsWebGL2() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2", { antialias: true });
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function Decoration({ scrollY }) {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (!window.matchMedia) return;
    const media = window.matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)");
    const update = () => setEnabled(media.matches && supportsWebGL2());
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  if (!enabled) return <StaticPanel />;
  return (
    <Suspense fallback={<StaticPanel />}>
      <AuthBrainPanel scrollYRef={scrollY} />
    </Suspense>
  );
}

/**
 * AuthLayout — Magnific-style split-panel shell.
 *
 * Desktop: 60% immersive 3D brain (left) / 40% glassmorphism form (right).
 * Mobile (<768px): full-width form only — brain panel hidden.
 *
 * All existing page props (icon, title, subtitle, footer, children) are preserved.
 */
export default function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
  const { scrollY } = useLocoScroll();
  const formRef = useRef(null);

  return (
    <div className="min-h-screen flex" style={{ background: "var(--aqla-graphite)" }}>

      {/* ── LEFT: 3D brain panel (hidden on mobile) ── */}
      <div aria-hidden="true" className="hidden md:block md:w-[60%] relative flex-shrink-0 sticky top-0 h-screen">
        <DecorationBoundary>
          <Decoration scrollY={scrollY} />
        </DecorationBoundary>
      </div>

      {/* ── RIGHT: Form panel ── */}
      <div
        ref={formRef}
        className="flex-1 md:w-[40%] overflow-y-auto relative"
        style={{ background: "var(--aqla-graphite)" }}
      >
        {/* subtle left border line */}
        <div
          className="hidden md:block absolute left-0 inset-y-0 w-px pointer-events-none z-10"
          style={{ background: "linear-gradient(to bottom, transparent, hsl(var(--primary) / 0.15), transparent)" }}
        />

        <div className="min-h-screen flex flex-col items-center justify-center px-6 py-12 relative aqla-grain">
          {/* Subtle background glow behind the form */}
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] max-w-full h-[500px] pointer-events-none"
            style={{
              background: "radial-gradient(circle, hsl(var(--primary) / 0.04) 0%, transparent 60%)",
            }}
          />

          <div className="w-full max-w-[380px] relative z-10">

            {/* Header */}
            <div className="text-center mb-10">
              {Icon && (
                <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl mb-6 shadow-2xl relative group">
                  <div className="absolute inset-0 rounded-2xl bg-primary/20 blur-xl opacity-50 group-hover:opacity-80 transition-opacity" />
                  <div className="relative w-full h-full rounded-2xl bg-card border border-primary/20 flex items-center justify-center">
                    <Icon className="w-6 h-6 text-primary" aria-hidden="true" />
                  </div>
                </div>
              )}
              {typeof title === "string" ? (
                <h1 className="text-3xl font-display font-medium tracking-tight text-foreground">{title}</h1>
              ) : (
                title
              )}
              {subtitle && (
                <p className="text-[15px] text-muted-foreground mt-2 font-light">{subtitle}</p>
              )}
            </div>

            {/* Form card - Premium Glassmorphism */}
            <div
              className="rounded-3xl p-5 sm:p-8 md:p-5 lg:p-8 space-y-6"
              style={{
                background: "linear-gradient(160deg, hsl(var(--card) / 0.85), hsl(var(--background) / 0.7))",
                border: "1px solid hsl(var(--border) / 0.8)",
                borderTop: "1px solid hsl(var(--muted-foreground) / 0.3)",
                boxShadow: "0 25px 50px -12px hsl(var(--background) / 0.8), inset 0 1px 0 hsl(var(--foreground) / 0.05)",
                backdropFilter: "blur(24px)",
              }}
            >
              {children}
            </div>

            {/* Footer */}
            {footer && (
              <div className="text-center text-[13px] text-muted-foreground mt-8 px-4">{footer}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
