import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import AdminLayout from "./components/AdminLayout";
import EmployeeLayout from "./components/EmployeeLayout";
import ManagerLayout from "./components/ManagerLayout";
import Login from "./pages/Login";
import AdminDashboard from "./pages/admin/Dashboard";
import AdminAttendance from "./pages/admin/Attendance";
import AdminEmployees from "./pages/admin/Employees";
import AdminReports from "./pages/admin/Reports";
import AdminTasks from "./pages/admin/Tasks";
import AdminLeaves from "./pages/admin/Leaves";
import AdminExpenses from "./pages/admin/Expenses";
import AdminAdvances from "./pages/admin/Advances";
import AdminPayroll from "./pages/admin/Payroll";
import AdminDailyWork from "./pages/admin/DailyWork";
import MasterPage from "./pages/admin/Master";
import AdminSettings from "./pages/admin/Settings";
import EmployeeHome from "./pages/employee/Home";
import EmployeeAttendance from "./pages/employee/Attendance";
import EmployeeTasks from "./pages/employee/Tasks";
import EmployeeDailyWork from "./pages/employee/DailyWork";
import EmployeeLeaves from "./pages/employee/Leaves";
import EmployeeExpenses from "./pages/employee/Expenses";
import EmployeeAdvancePayment from "./pages/employee/AdvancePayment";
import EmployeePayment from "./pages/employee/Payment";
import ManagerDashboard from "./pages/manager/Dashboard";
import ManagerAttendance from "./pages/manager/Attendance";
import ManagerTeam from "./pages/manager/Team";
import EmployeeDetail from "./pages/EmployeeDetail";
import RulesPage from "./pages/Rules";
import ChatPage from "./pages/Chat";
import { FirstLoginPasswordChange } from "./components/PasswordChange";
import { homePath } from "./lib/format";

function Gate({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0A0E1A] text-white">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-white/20 border-t-teal-300" />
          <p className="text-sm text-slate-300">Opening KP Industries</p>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={homePath(user.role)} replace />;
  return children;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#0A0E1A] text-white">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-white/20 border-t-teal-300" />
          <p className="text-sm text-slate-300">Opening KP Industries</p>
        </div>
      </div>
    );
  }
  if (user?.mustChangePassword) return <FirstLoginPasswordChange />;
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/login" element={<Login />} />
      <Route path="/admin/login" element={<Login />} />
      <Route path="/manager/login" element={<Login />} />
      <Route path="/employee/login" element={<Login />} />
      <Route
        path="/admin"
        element={
          <Gate role="admin">
            <AdminLayout />
          </Gate>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="attendance" element={<AdminAttendance />} />
        <Route path="employees" element={<AdminEmployees />} />
        <Route path="employees/:id" element={<EmployeeDetail />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="leaves" element={<AdminLeaves />} />
        <Route path="expenses" element={<AdminExpenses />} />
        <Route path="advances" element={<AdminAdvances />} />
        <Route path="payroll" element={<AdminPayroll />} />
        <Route path="tasks" element={<AdminTasks />} />
        <Route path="daily-work" element={<AdminDailyWork />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="salary-template" element={<MasterPage type="salary-template" />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="manage/salary-template" element={<Navigate to="/admin/salary-template" replace />} />
        <Route path="manage/:type" element={<Navigate to="/admin/settings" replace />} />
      </Route>
      <Route
        path="/employee"
        element={
          <Gate role="employee">
            <EmployeeLayout />
          </Gate>
        }
      >
        <Route index element={<EmployeeHome />} />
        <Route path="attendance" element={<EmployeeAttendance />} />
        <Route path="tasks" element={<EmployeeTasks />} />
        <Route path="daily-work" element={<EmployeeDailyWork />} />
        <Route path="leave" element={<EmployeeLeaves />} />
        <Route path="leaves" element={<EmployeeLeaves />} />
        <Route path="expenses" element={<EmployeeExpenses />} />
        <Route path="advance-payment" element={<EmployeeAdvancePayment />} />
        <Route path="payment" element={<EmployeePayment />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="rules" element={<RulesPage />} />
      </Route>
      <Route
        path="/manager"
        element={
          <Gate role="manager">
            <ManagerLayout />
          </Gate>
        }
      >
        <Route index element={<ManagerDashboard />} />
        <Route path="team" element={<ManagerTeam />} />
        <Route path="team/:id" element={<EmployeeDetail />} />
        <Route path="attendance" element={<ManagerAttendance />} />
        <Route path="tasks" element={<AdminTasks />} />
        <Route path="daily-work" element={<AdminDailyWork />} />
        <Route path="leaves" element={<AdminLeaves />} />
        <Route path="expenses" element={<AdminExpenses />} />
        <Route path="advances" element={<AdminAdvances />} />
        <Route path="payroll" element={<AdminPayroll />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="rules" element={<RulesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return <AppRoutes />;
}
