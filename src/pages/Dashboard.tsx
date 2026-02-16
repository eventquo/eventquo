import { useAuth } from "@/hooks/useAuth";
import { Navigate } from "react-router-dom";

const Dashboard = () => {
  const { role, loading } = useAuth();

  if (loading) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;

  if (role === "admin") return <Navigate to="/admin" replace />;

  // Client portal
  return <Navigate to="/my-trips" replace />;
};

export default Dashboard;
