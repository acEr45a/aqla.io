import { useLocation } from "react-router-dom";

// A keyed accent restarts on navigation without hiding content or intercepting input.
export default function RouteAccent() {
  const { pathname } = useLocation();
  return <div key={pathname} className="aqla-route-glint" aria-hidden="true" />;
}
