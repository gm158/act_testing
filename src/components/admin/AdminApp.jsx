import { useEffect, useState } from "react";
import AdminSidebar from "./AdminSidebar";
import AdminTopbar from "./AdminTopbar";
import AdminBottomNav from "./AdminBottomNav";
import DashboardPage from "./DashboardPage";
import KanbanQueuePage from "./KanbanQueuePage";
import InventoryPage from "./InventoryPage";
import AdminUserPage from "./AdminUserPage";
import MenuModal from "../modals/MenuModal";
import AdminAccountModal from "../modals/AdminAccountModal";

export default function AdminApp(props) {
  const role = props.currentUser?.role;
  const isAdmin = role === "admin";
  const isStallAdmin = role === "stall_admin";
  const isStaff = role === "staff";
  const isMenuManager = isAdmin || isStallAdmin;
  const hasStallAssignment = isAdmin ||
    (Number.isInteger(Number(props.currentUser?.stall_id)) &&
      Number(props.currentUser.stall_id) > 0);
  const canProcessOrders = isAdmin || ((isStallAdmin || isStaff) && hasStallAssignment);
  const menu = isStallAdmin || isStaff
    ? props.menu.filter((item) =>
      Number(item.stall_id) === Number(props.currentUser.stall_id)
    )
    : props.menu;
  const [tab, setTab] = useState(
    isAdmin || isStallAdmin ? "dashboard" : "queue"
  );
  const [menuModal, setMenuModal] = useState(null); 
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminOrders, setAdminOrders] = useState([]);

  // Fetch orders globally for the Admin side (Badges + Kanban)
  useEffect(() => {
    if (!canProcessOrders) return;
    const fetchOrders = async () => {
      try {
        const res = await fetch("/api/orders");
        if (!res.ok) throw new Error(`Order list request failed: ${res.status}`);
        const data = await res.json();
        setAdminOrders(data.orders || []);
      } catch (err) {
        console.error("[orders] admin queue refresh failed:", err);
      }
    };
    
    fetchOrders();
    const interval = setInterval(fetchOrders, 2000);
    return () => clearInterval(interval);
  }, [canProcessOrders]);

  const activeOrdersCount = adminOrders.filter(
    (o) => o.status !== "Completed" && o.status !== "Cancelled"
  ).length;

  const titles = {
    dashboard: "Dashboard",
    queue: "Order queue",
    inventory: "Inventory",
    user: "Admin & System",
  };

  return (
    <div className="min-h-screen bg-[#f7faf7] md:flex">
      <AdminSidebar 
        active={tab} 
        onChange={setTab} 
        onLogout={props.onLogout} 
        activeCount={activeOrdersCount} 
        role={props.currentUser?.role}
      />
      
      <div className="flex-1 min-h-screen md:ml-[226px] pb-[78px] md:pb-0">
        <AdminTopbar
          title={(isStallAdmin || isStaff) && tab === "user" ? "My Account" : titles[tab]}
          currentUser={props.currentUser}
        />
        <main className="px-[14px] md:px-[30px] py-5 md:py-7 max-w-[1500px] mx-auto">
          {!hasStallAssignment && (
            <div className="bg-white border border-line rounded-[11px] p-4 text-sm">
              This account is not assigned to a stall. Ask the master admin to assign one.
            </div>
          )}
          {hasStallAssignment && (
            <>
              {canProcessOrders && tab === "dashboard" && (
                <DashboardPage {...props} menu={menu} orders={adminOrders} onNavigate={setTab} />
              )}
              {canProcessOrders && tab === "queue" && (
                <KanbanQueuePage
                  {...props}
                  orders={adminOrders}
                  setOrders={setAdminOrders}
                  notify={props.notify}
                />
              )}
              {tab === "inventory" && (
                <InventoryPage
                  {...props}
                  menu={menu}
                  readOnly={!isMenuManager}
                  onOpenModal={setMenuModal}
                  refreshMenu={props.refreshMenu}
                />
              )}
            </>
          )}
          
          {(isAdmin || isStallAdmin || isStaff) && tab === "user" && (
            <AdminUserPage {...props} onAddAdmin={() => setShowAdminModal(true)} />
          )}
        </main>
      </div>
      
      <AdminBottomNav 
        active={tab} 
        onChange={setTab} 
        activeCount={activeOrdersCount} 
        role={props.currentUser?.role}
      />
      
      {isMenuManager && menuModal && (
        <MenuModal 
          item={menuModal === "add" ? null : menuModal}
          onClose={() => setMenuModal(null)} 
          {...props} 
          menu={menu}
        />
      )}
      {(isAdmin || isStallAdmin) && showAdminModal && (
        <AdminAccountModal onClose={() => setShowAdminModal(false)} {...props} />
      )}
    </div>
  );
}