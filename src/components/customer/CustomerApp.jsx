import { useState } from "react";
import CustomerTopbar from "./CustomerTopbar";
import CustomerNav from "./CustomerNav";
import HomePage from "./HomePage";
import OrdersPage from "./OrdersPage";
import CartPage from "./CartPage";
import ProfilePage from "./ProfilePage";

export default function CustomerApp(props) {
  const [tab, setTab] = useState("home");
  const { currentUser, cart } = props;
  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);

  return (
    <div
      className="
        min-h-screen bg-[#f8fbf8]
        md:grid
        md:[grid-template-columns:230px_1fr]
        md:[grid-template-rows:66px_1fr]
        md:[grid-template-areas:'sidebar_topbar'_'sidebar_main']
      "
    >
      <CustomerNav active={tab} onChange={setTab} cartCount={cartCount} />

      <CustomerTopbar
        name={currentUser.name}
        onAvatarClick={() => setTab("user")}
        onHomeClick={() => setTab("home")}
      />

      <main
        className="
          [grid-area:main]
          w-full max-w-[1120px] mx-auto
          px-[14px] pt-[17px] pb-[105px]
          md:px-6 md:pt-7 md:pb-10
        "
      >
        {tab === "home" && <HomePage {...props} />}
        {tab === "orders" && <OrdersPage {...props} />}
        {tab === "cart" && <CartPage {...props} setTab={setTab} />}
        {tab === "user" && <ProfilePage {...props} />}
      </main>
    </div>
  );
}