import { useState } from "react";

export default function AuthScreen({ login, notify }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });

  const submit = async (e) => {
    e.preventDefault();

    if (mode === "login") {
      try {
        const res = await fetch("/api/orders/users/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: form.email,
            password: form.password,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return notify(data.error || "Incorrect email or password.");
        }

        login(data.user);
      } catch {
        notify("Unable to sign in. Check your connection and try again.");
      }
    } else {
      try {
        const res = await fetch("/api/orders/users/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            email: form.email,
            password: form.password,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return notify(data.error || "Could not create account.");
        }

        const u = data.user;
        notify("Account created. Welcome to HandaTala!");
        login(u);
      } catch {
        notify("Unable to create account. Check your connection and try again.");
      }
    }
  };

  const inputCls =
    "border border-[#dce8de] rounded-[9px] px-3 py-[13px] bg-[#fbfdfb] min-w-0 w-full";
  const labelCls = "grid gap-2 font-[650] text-xs";

  return (
    <main className="min-h-screen grid grid-cols-1 md:grid-cols-2 bg-white">
      <section className="hidden md:flex flex-col justify-between
        bg-gradient-to-br from-[#0b6629] to-green text-white
        px-[clamp(28px,7vw,100px)] py-12 min-h-screen relative overflow-hidden">
        <div className="flex items-center gap-[11px] text-xl font-extrabold">
          <span className="brand-mark !bg-white !text-green">H</span> HandaTala
        </div>
        <div className="max-w-[480px] relative z-10">
          <span className="eyebrow !text-[#b8e9c5]">GOOD FOOD. EASY ORDERS.</span>
          <h1 className="text-[clamp(34px,4vw,58px)] leading-[1.08]
            tracking-[-2px] my-[17px] font-bold">
            Your next favorite meal is just a few taps away.
          </h1>
          <p className="text-[#d8f0de] leading-[1.8] max-w-[390px]">
            Browse delicious meals from your favorite campus stalls and order with ease.
          </p>
        </div>
        <div className="text-[clamp(65px,9vw,125px)] tracking-[10px] -rotate-[8deg]
          drop-shadow-[0_18px_14px_#003c1d66]">
          🍔 <span className="text-[.7em]">🍟</span> 🍜
        </div>
      </section>

      <section className="grid place-items-center px-6 py-10">
        <div className="w-full max-w-[400px]">
          <div className="flex md:hidden items-center gap-[9px] text-green-dark
            font-extrabold mb-[45px]">
            <span className="brand-mark">H</span> HandaTala
          </div>

          <span className="eyebrow">WELCOME TO HANDATALA</span>
          <h2 className="text-[32px] mt-[10px] mb-[7px] tracking-[-1px] font-bold">
            {mode === "login" ? "Welcome back!" : "Create your account"}
          </h2>
          <p className="text-muted mb-7">
            {mode === "login"
              ? "Sign in to continue to your account."
              : "Sign up to start ordering your favorite meals."}
          </p>

          <form onSubmit={submit} className="grid gap-[17px]">
            {mode === "signup" && (
              <label className={labelCls}>
                Full name
                <input required value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Your full name" className={inputCls} />
              </label>
            )}
            <label className={labelCls}>
              Email address
              <input required type="email" value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com" className={inputCls} />
            </label>
            <label className={labelCls}>
              Password
              <input required type="password" minLength={mode === "signup" ? 10 : undefined}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={mode === "signup" ? "At least 10 characters" : "Enter your password"}
                className={inputCls} />
            </label>
            <button className="btn btn-green w-full">
              {mode === "login" ? "Sign in" : "Create account"} <span>→</span>
            </button>
          </form>

          <p className="text-center my-[23px] text-muted text-xs">
            {mode === "login" ? "Don't have an account? " : "Already have an account? "}
            <button type="button" className="text-green font-extrabold bg-transparent border-0"
              onClick={() => setMode(mode === "login" ? "signup" : "login")}>
              {mode === "login" ? "Sign up" : "Sign in"}
            </button>
          </p>

        </div>
      </section>
    </main>
  );
}