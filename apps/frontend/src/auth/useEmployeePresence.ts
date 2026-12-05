import { useEffect } from "react";
import { markEmployeePresent } from "../api/employeeSocial";

export function useEmployeePresence(employeeId: number | undefined) {
  useEffect(() => {
    if (!employeeId) return;
    const controller = new AbortController();
    let pending = false;
    const mark = async () => {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      try {
        await markEmployeePresent(controller.signal);
      } catch {
        // Retry on the next interval. Presence must not disrupt login or navigation.
      } finally {
        pending = false;
      }
    };
    void mark();
    const interval = window.setInterval(mark, 25_000);
    document.addEventListener("visibilitychange", mark);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", mark);
    };
  }, [employeeId]);
}
