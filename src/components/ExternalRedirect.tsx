import { useEffect } from "react";
import { useLocation } from "react-router-dom";

interface Props {
  /** Target origin, e.g. "https://eventquo.com" */
  toOrigin: string;
  /** If true, keep the current path+search+hash; else use the provided path. */
  preservePath?: boolean;
  /** Explicit target path (used when preservePath is false). */
  toPath?: string;
}

/**
 * Hard external redirect (replaces history entry).
 * Renders nothing while the browser navigates away.
 */
export default function ExternalRedirect({ toOrigin, preservePath = false, toPath = "/" }: Props) {
  const location = useLocation();
  useEffect(() => {
    const target = preservePath
      ? `${toOrigin}${location.pathname}${location.search}${location.hash}`
      : `${toOrigin}${toPath}`;
    window.location.replace(target);
  }, [toOrigin, preservePath, toPath, location]);
  return null;
}
