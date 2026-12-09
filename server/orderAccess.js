export function canAccessOrderStall(user, stallId) {
  if (user?.role === "admin") return true;
  const assignedStallId = Number(user?.stall_id);
  const targetStallId = Number(stallId);
  return ["staff", "stall_admin"].includes(user?.role) &&
    Number.isInteger(assignedStallId) &&
    assignedStallId > 0 &&
    assignedStallId === targetStallId;
}

export function aggregateStallOrderStatuses(statuses) {
  if (!statuses.length) return null;
  if (statuses.every((status) => status === "Cancelled")) return "Cancelled";
  if (statuses.includes("Preparing")) return "Preparing";
  if (statuses.includes("Ready for pickup")) return "Ready for pickup";
  return "Completed";
}
