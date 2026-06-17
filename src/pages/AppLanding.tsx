import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import FullPageLoader from "@/components/FullPageLoader";

/**
 * Root landing on app.eventquo.com.
 *  - Signed-in users → /dashboard (which routes them to the right portal)
 *  - Signed-out users → /auth
 * Marketing root ("/") on eventquo.com lives in the separate marketing project.
 */
export default function AppLanding() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (user) {
      navigate("/dashboard", { replace: true });
    } else {
      navigate("/auth", { replace: true });
    }
  }, [user, loading, navigate]);

  return <FullPageLoader />;
}
