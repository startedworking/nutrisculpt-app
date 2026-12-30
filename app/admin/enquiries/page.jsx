import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { isAdminConfigured, verifyAdminSession, SESSION_COOKIE_NAME } from "@/lib/admin-auth";
import { ADMIN_VIEWS, APPOINTMENT_WINDOWS, ENQUIRY_FILTER_LABELS, FOLLOW_UP_LABELS } from "@/lib/admin-enquiry-workspace.mjs";
import DashboardClient from "./DashboardClient";
import AdminShell from "./AdminShell";
import AccountSettings from "./AccountSettings";
import { databaseAdminEnabled } from "@/lib/admin-account.mjs";
import AdminOverview from "./AdminOverview";

export const dynamic = "force-dynamic";
export const metadata = { title: "NutriSculpt Enquiry Manager" };

async function getSession() {
  if (!isAdminConfigured()) return { configured: false, session: null };
  const cookieStore = await cookies();
  try {
    return { configured: true, session: await verifyAdminSession(cookieStore.get(SESSION_COOKIE_NAME)?.value) };
  } catch {
    return { configured: false, session: null };
  }
}

export default async function AdminEnquiriesPage({ searchParams }) {
  const { configured, session } = await getSession();
  if (!configured) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-12 dark:bg-gray-900">
        <div className="mx-auto max-w-2xl rounded-xl border border-amber-200 bg-white p-6 shadow-sm dark:border-amber-800 dark:bg-gray-800">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Enquiry dashboard unavailable</h1>
          <p className="mt-3 text-gray-700 dark:text-gray-300">
            Admin sign-in is temporarily unavailable. Please try again later.
          </p>
        </div>
      </div>
    );
  }
  if (!session) {
    redirect("/admin/login");
  }
  const params = await searchParams;
  const requested = params?.view;
  const securityEnabled = databaseAdminEnabled();
  const view = securityEnabled && requested === "security" ? "security"
    : typeof requested === "string" && Object.hasOwn(ADMIN_VIEWS, requested) ? requested : "enquiries";
  const initialStatus = view === "enquiries"
    ? (typeof params?.status === "string" && Object.hasOwn(ENQUIRY_FILTER_LABELS, params.status) ? params.status : "open")
    : view === "closed" ? "closed" : "all";
  const initialFollowUp = view === "follow-ups" && typeof params?.followUp === "string" &&
    Object.hasOwn(FOLLOW_UP_LABELS, params.followUp) ? params.followUp : "scheduled";
  const initialAppointmentWindow = view === "consultations" && typeof params?.appointmentWindow === "string" &&
    Object.hasOwn(APPOINTMENT_WINDOWS, params.appointmentWindow) ? params.appointmentWindow : "today";
  return (
    <AdminShell view={view} email={session.sub} securityEnabled={securityEnabled}>
      {view === "security" ? <AccountSettings email={session.sub} verified={!!session.verified}
        activity={JSON.parse(session.activity)} mailError={session.mail_error} enabled={!!session.enabled} remaining={session.remaining} recovered={!!session.recovered} /> : view === "overview" ? <AdminOverview /> : (
        <DashboardClient key={`${view}-${initialStatus}-${initialFollowUp}-${initialAppointmentWindow}`}
          view={view} initialStatus={initialStatus} initialFollowUp={initialFollowUp} initialAppointmentWindow={initialAppointmentWindow} />
      )}
    </AdminShell>
  );
}
