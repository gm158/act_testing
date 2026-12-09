export const money = (n) =>
  "₱ " + Number(n).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const uid = () =>
  Math.random().toString(36).slice(2, 9).toUpperCase();

export const now = () =>
  new Date().toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export const foodFallback =
  "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600";

export const statusClass = (s) =>
  s === "Completed"
    ? "status-blue"
    : s === "Ready for pickup"
    ? "status-green"
    : "";