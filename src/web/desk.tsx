import { Empty } from "./bits";

// Reception's own steps: the desk after a visit, a website request, a late patient, the evening list and calls.

/** After the visit: print, sell, take the money, book the next visit, and say goodbye. */
export function Desk({ appt }: { appt: number }) { return <Empty>{appt}</Empty>; }
/** A website request becomes a booked visit in one step. */
export function Confirm({ lead }: { lead: number }) { return <Empty>{lead}</Empty>; }
/** Someone who has not come yet. */
export function Late({ appt }: { appt: number }) { return <Empty>{appt}</Empty>; }
/** Visits that nobody finished. */
export function Unfinished() { return <Empty>Nothing is open.</Empty>; }
/** How a call ended. */
export function Outcome({ call }: { call: number }) { return <Empty>{call}</Empty>; }
/** Visits that lie in blocked time and must move. */
export function ToMove({ doctor }: { doctor: number }) { return <Empty>{doctor}</Empty>; }
