import { useEffect } from "react";
import Toast from "./components/Toast";
import OfflineBanner from "./components/OfflineBanner";
import AuthScreen from "./components/AuthScreen";
import CustomerApp from "./components/customer/CustomerApp";
import AdminApp from "./components/admin/AdminApp";
import { useAppData } from "./hooks/useAppData";
import { autoRetryFailedOnLoad } from "./lib/syncQueue";

export default function App() {
  const store = useAppData();
  // Destructure the new login/logout functions
  const { currentUser, logout, toastMsg } = store;

  // Auto-retry any transient failures from a previous session on load
  useEffect(() => {
    autoRetryFailedOnLoad().catch((err) => {
      console.warn("[Sync] auto-retry skipped:", err?.message);
    });
  }, []);

  useEffect(() => {
    const retryAfterLogin = () => {
      autoRetryFailedOnLoad().catch((err) => {
        console.warn("[Sync] login retry skipped:", err?.message);
      });
    };
    window.addEventListener("handatala-authenticated", retryAfterLogin);
    return () => window.removeEventListener("handatala-authenticated", retryAfterLogin);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    const trackingId = params.get("trackingId");
    if (!payment) return;

    if (payment === "success") {
      store.notify(
        trackingId
          ? `Payment submitted for ${trackingId}; status updates after Xendit confirms it.`
          : "Payment submitted; status updates after Xendit confirms it."
      );
    } else if (payment === "failed") {
      store.notify(
        trackingId
          ? `Payment was not completed for order ${trackingId}.`
          : "Payment was not completed."
      );
    }

    params.delete("payment");
    params.delete("trackingId");
    const next = params.toString();
    const cleanUrl = `${window.location.pathname}${next ? `?${next}` : ""}${window.location.hash}`;
    window.history.replaceState({}, "", cleanUrl);
  }, [store]);

  return (
    <>
      <OfflineBanner />
      <Toast msg={toastMsg} />
      {store.authLoading ? null : !currentUser && <AuthScreen {...store} />}
      {currentUser?.role === "admin" && <AdminApp {...store} onLogout={logout} />}
      {currentUser?.role === "stall_admin" && <AdminApp {...store} onLogout={logout} />}
      {currentUser?.role === "staff" && <AdminApp {...store} onLogout={logout} />}
      {currentUser?.role === "customer" && <CustomerApp {...store} onLogout={logout} />}
    </>
  );
}