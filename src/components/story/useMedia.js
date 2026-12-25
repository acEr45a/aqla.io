import { useEffect, useState } from "react";
export function useMedia(query) {
  // Development diagnostics exercise the same reduced-motion branch when the
  // browser harness cannot emulate operating-system media preferences.
  const forcedReduction = import.meta.env.DEV && query === "(prefers-reduced-motion: reduce)" && new URLSearchParams(window.location.search).get("motion") === "reduce";
  const [matches, setMatches] = useState(() => forcedReduction || window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(forcedReduction || media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query, forcedReduction]);
  return matches;
}
