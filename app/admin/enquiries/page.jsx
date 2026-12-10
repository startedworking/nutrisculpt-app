import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { isAdminConfigured, verifyAdminSession, SESSION_COOKIE_NAME } from "@/lib/admin-auth";
import { ADMIN_VIEWS, APPOINTMENT_WINDOWS, ENQUIRY_FILTER_LABELS, FOLLOW_UP_LABELS } from "@/lib/admin-enquiry-workspace.mjs";
import DashboardClient from "./DashboardClient";
import AdminShell from "./AdminShell";
import AdminOverview from "./AdminOverview";

export const dynamic = "force-dynamic";
export const metadata = { title: "NutriSculpt Enquiry Manager" };

async function getSession() {
  if (!isAdminConfigured()) return { configured: false, session: null };
  const cookieStore = await cookies();
  return { configured: true, session: verifyAdminSession(cookieStore.get(SESSION_COOKIE_NAME)?.value) };
}

export default async function AdminEnquiriesPage({ searchParams }) {
  const { configured, session } = await getSession();
  if (!configured) {
    return (
      <div className="min-h-screen bg-gray-50 px-4 py-12 dark:bg-gray-900">
        <div className="mx-auto max-w-2xl rounded-xl border border-amber-200 bg-white p-6 shadow-sm dark:border-amber-800 dark:bg-gray-800">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Admin configuration required</h1>
          <p className="mt-3 text-gray-700 dark:text-gray-300">
            The enquiry dashboard cannot be enabled because administrator authentication is not fully configured.
          </p>
          <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-gray-700 dark:text-gray-300">
            <li>Set <code>ADMIN_SESSION_SECRET</code> to a strong random secret.</li>
            <li>Set <code>ADMIN_EMAIL</code> to the authorized administrator email.</li>
            <li>Set <code>ADMIN_PASSWORD_HASH</code> (generate with <code>node scripts/generate-admin-hash.js &quot;your-password&quot;</code>).</li>
          </ul>
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-400">Configure these server-side environment variables and restart the application. No dashboard data is exposed.</p>
        </div>
      </div>
    );
  }
  if (!session) {
    redirect("/admin/login");
  }
  const params = await searchParams;
  const requested = params?.view;
  const view = typeof requested === "string" && Object.hasOwn(ADMIN_VIEWS, requested) ? requested : "enquiries";
  const initialStatus = view === "enquiries"
    ? (typeof params?.status === "string" && Object.hasOwn(ENQUIRY_FILTER_LABELS, params.status) ? params.status : "open")
    : view === "closed" ? "closed" : "all";
  const initialFollowUp = view === "follow-ups" && typeof params?.followUp === "string" &&
    Object.hasOwn(FOLLOW_UP_LABELS, params.followUp) ? params.followUp : "scheduled";
  const initialAppointmentWindow = view === "consultations" && typeof params?.appointmentWindow === "string" &&
    Object.hasOwn(APPOINTMENT_WINDOWS, params.appointmentWindow) ? params.appointmentWindow : "today";
  return (
    <AdminShell view={view} email={session.sub}>
      {view === "overview" ? <AdminOverview /> : (
        <DashboardClient key={`${view}-${initialStatus}-${initialFollowUp}-${initialAppointmentWindow}`}
          view={view} initialStatus={initialStatus} initialFollowUp={initialFollowUp} initialAppointmentWindow={initialAppointmentWindow} />
      )}
    </AdminShell>
  );
}
