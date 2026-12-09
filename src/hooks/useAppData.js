import { useCallback, useEffect, useState } from "react";
import { cacheMenu, getCachedMenu } from "../db/localDB";

const loadCart = () => {
  try {
    return JSON.parse(localStorage.getItem("ht_cart")) || {};
  } catch {
    return {};
  }
};

export function useAppData() {
  const [menu, setMenu] = useState([]);
  const [users, setUsers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [cart, setCart] = useState(loadCart);
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState("");

  const fetchMenu = useCallback(async () => {
    try {
      const res = await fetch("/api/menu");
      if (!res.ok) throw new Error(`Menu request failed: ${res.status}`);
      const data = await res.json();
      setMenu(await cacheMenu(data.menu, { merge: data.scoped === true }));
    } catch (err) {
      const cached = await getCachedMenu();
      if (cached.length) setMenu(cached);
      else console.error("[menu] fetch failed and no cached menu is available:", err);
    }
  }, []);

  const fetchUsers = async () => {
    const res = await fetch("/api/orders/users/admins");
    if (!res.ok) throw new Error(`Administrator list request failed: ${res.status}`);
    const data = await res.json();
    setUsers(data.users);
  };

  useEffect(() => {
    localStorage.removeItem("ht_users");
    localStorage.removeItem("ht_session");
    fetchMenu();
    fetch("/api/orders/users/me")
      .then(async (res) => {
        if (res.status === 401) return null;
        if (!res.ok) throw new Error(`Session request failed: ${res.status}`);
        const data = await res.json();
        return data.user;
      })
      .then((user) => {
        setCurrentUser(user);
        if (user) window.dispatchEvent(new Event("handatala-authenticated"));
      })
      .catch((err) => console.error("[auth] session restore failed:", err))
      .finally(() => setAuthLoading(false));
  }, [fetchMenu]);

  useEffect(() => {
    if (currentUser?.role !== "customer") return;
    const refreshWhenOnline = () => {
      if (navigator.onLine) fetchMenu();
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refreshWhenOnline();
    };
    const interval = setInterval(refreshWhenVisible, 5000);
    window.addEventListener("online", refreshWhenOnline);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    refreshWhenOnline();
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", refreshWhenOnline);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [currentUser?.role, fetchMenu]);

  useEffect(() => {
    if (!currentUser || currentUser.role !== "customer") return;

    const fetchLiveOrders = async () => {
      try {
        const res = await fetch(`/api/orders/track/${currentUser.email}`);
        if (res.status === 401) {
          setCurrentUser(null);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          setOrders((prevOrders) => {
            const localOnly = prevOrders.filter((o) => o.id.startsWith("LOCAL-") || o._queued);
            return [...localOnly, ...data.orders.filter((serverOrder) =>
              !localOnly.some((localOrder) => localOrder.id === serverOrder.id)
            )];
          });
        }
      } catch (err) {
        console.error("[orders] refresh failed:", err);
      }
    };

    fetchLiveOrders();
    const interval = setInterval(fetchLiveOrders, 2000);
    return () => clearInterval(interval);
  }, [currentUser]);

  useEffect(() => {
    const applyMappings = (items) => {
      const mappings = new Map((items || []).map((item) => [item.localId, item.trackingId]));
      setOrders((previous) => previous.map((order) => {
        const localKey = order.idempotencyKey ||
          (order.id?.startsWith("LOCAL-") ? order.id.slice("LOCAL-".length) : null);
        const trackingId = localKey && mappings.get(localKey);
        return trackingId
          ? {
            ...order,
            id: trackingId,
            status: order.payment === "GCash (Xendit)" ? "Pending payment" : order.status,
            _queued: false,
            payment_status: "Pending",
          }
          : order;
      }));
    };
    const handleOrdersSynced = (event) => {
      applyMappings(event.detail);
      fetchMenu();
    };
    const handleInventorySynced = () => fetchMenu();
    const handleServiceWorkerMessage = (event) => {
      if (event.data?.type === "SYNC_DONE") {
        applyMappings(event.data.result?.syncedOrders);
        if (event.data.result?.synced > 0 || event.data.inventoryResult?.synced > 0) {
          fetchMenu();
        }
      }
    };
    window.addEventListener("orders-synced", handleOrdersSynced);
    window.addEventListener("inventory-synced", handleInventorySynced);
    navigator.serviceWorker?.addEventListener("message", handleServiceWorkerMessage);
    return () => {
      window.removeEventListener("orders-synced", handleOrdersSynced);
      window.removeEventListener("inventory-synced", handleInventorySynced);
      navigator.serviceWorker?.removeEventListener("message", handleServiceWorkerMessage);
    };
  }, [fetchMenu]);

  useEffect(() => {
    localStorage.setItem("ht_cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (["admin", "stall_admin"].includes(currentUser?.role)) {
      fetchUsers().catch((err) => console.error("[auth] administrator list failed:", err));
    }
  }, [currentUser]);

  const login = (user) => {
    setCurrentUser(user);
    window.dispatchEvent(new Event("handatala-authenticated"));
  };

  const logout = async () => {
    try {
      const res = await fetch("/api/orders/users/logout", { method: "POST" });
      if (!res.ok) throw new Error(`Logout request failed: ${res.status}`);
      setCurrentUser(null);
      setUsers([]);
      setOrders([]);
    } catch (err) {
      console.error("[auth] logout failed:", err);
      notify("Could not sign out. Please try again.");
    }
  };

  const notify = (msg) => {
    setToastMsg(msg);
    clearTimeout(window.__toastT);
    window.__toastT = setTimeout(() => setToastMsg(""), 2500);
  };

  return {
    menu, setMenu, refreshMenu: fetchMenu,
    users, setUsers, orders, setOrders,
    refreshUsers: fetchUsers, cart, setCart, currentUser, authLoading, login, logout,
    toastMsg, notify,
  };
}