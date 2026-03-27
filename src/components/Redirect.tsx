import { Navigate, useLocation } from "react-router-dom";
import { REDIRECTS } from "@/lib/routes";

/** Renders a 301-style redirect for legacy URLs */
const Redirect = () => {
  const { pathname, search } = useLocation();
  const target = REDIRECTS[pathname];
  if (!target) return <Navigate to="/" replace />;
  return <Navigate to={`${target}${search}`} replace />;
};

export default Redirect;
