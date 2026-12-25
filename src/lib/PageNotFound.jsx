import React from "react";
import { Link } from "react-router-dom";
import AqlaLogo from "@/components/AqlaLogo";
import { Button } from "@/components/ui/button";

export default function PageNotFound() {
  return (
    <main className="min-h-svh grid place-items-center bg-background aqla-glow px-6 py-12">
      <div className="w-full max-w-md">
        <AqlaLogo />
        <p className="mt-12 text-sm text-primary tabular-nums">404</p>
        <h1 className="mt-3 text-4xl font-light text-foreground">Page not found</h1>
        <p className="mt-4 leading-relaxed text-muted-foreground">
          This link may be out of date. Check the address or use one of these links to continue.
        </p>
        <nav aria-label="Page alternatives" className="mt-8 flex flex-wrap gap-3">
          <Button asChild className="min-h-11 px-6"><Link to="/">Home</Link></Button>
          <Button asChild variant="outline" className="min-h-11 px-6"><Link to="/docs">Docs</Link></Button>
        </nav>
      </div>
    </main>
  );
}
