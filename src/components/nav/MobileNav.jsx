import React, { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Sheet, SheetTitle, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { MoreHorizontal } from "lucide-react";

export default function MobileNav({ primary, secondary }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  // The sheet lives in a portal outside the responsive navigation bar.
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 768px)");
    const dismiss = () => { if (desktop.matches) setOpen(false); };
    dismiss();
    desktop.addEventListener("change", dismiss);
    return () => desktop.removeEventListener("change", dismiss);
  }, [open]);
  useEffect(() => { setOpen(false); }, [pathname]);

  const moreActive = secondary.some((item) => item.to === pathname);

  return (
    <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border/60 bg-background/90 backdrop-blur-lg">
      <div className="grid grid-cols-4 pb-[env(safe-area-inset-bottom)]">
        {primary.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) =>
            `flex min-w-0 flex-col items-center gap-1 py-2.5 text-xs ${isActive ? "text-primary" : "text-muted-foreground"}`}>
            <Icon aria-hidden="true" className="w-5 h-5" strokeWidth={1.75} />
            <span className="truncate max-w-full px-1">{label}</span>
          </NavLink>
        ))}
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger className={`flex min-w-0 flex-col items-center gap-1 py-2.5 text-xs ${moreActive ? "text-primary" : "text-muted-foreground"}`}>
            <MoreHorizontal aria-hidden="true" className="w-5 h-5" strokeWidth={1.75} />
            <span>More</span>
          </SheetTrigger>
          <SheetContent side="bottom" aria-describedby={undefined} className="max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-3xl [&>button]:right-2 [&>button]:top-2 [&>button]:p-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <SheetTitle>More</SheetTitle>
            <div className="grid grid-cols-2 min-[380px]:grid-cols-3 gap-3 pt-4">
              {secondary.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) =>
                  `flex min-w-0 flex-col items-center gap-2 rounded-2xl border py-4 text-xs ${
                    isActive ? "border-primary/40 bg-primary/5 text-primary" : "border-border/60 text-muted-foreground"}`}>
                  <Icon aria-hidden="true" className="w-5 h-5" strokeWidth={1.75} />
                  <span className="text-center leading-tight px-1">{label}</span>
                </NavLink>
              ))}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
