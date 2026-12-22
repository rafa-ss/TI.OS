import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './routes/ProtectedRoute';
import AppLayout from './layouts/AppLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Orders from './pages/Orders';
import OrderDetail from './pages/OrderDetail';
import Equipment from './pages/Equipment';
import Laboratories from './pages/Laboratories';
import LaboratoryDetail from './pages/LaboratoryDetail';
import Chat from './pages/Chat';
import Profile from './pages/Profile';
import EquipmentDetail from './pages/EquipmentDetail';
import Schools from './pages/Schools';
import Users from './pages/Users';
import Reports from './pages/Reports';
import InternetRequests from './pages/InternetRequests';
import InternetPublic from './pages/InternetPublic';
import InternetNotice from './pages/InternetNotice';
import Settings from './pages/Settings';
import SchoolPortal from './pages/SchoolPortal';
import StaffSupport from './pages/StaffSupport';

export default function App() {
  const isDedicatedSchoolHost = /^(suporte|portal-escolas)\./i.test(window.location.hostname);
  if (isDedicatedSchoolHost) return <SchoolPortal />;
  return (
    <div className="theme-root">
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/internet-escolas" element={<InternetNotice />} />
      <Route path="/internet-escolas/acompanhar" element={<InternetPublic />} />
      <Route path="/portal-escolas/*" element={<SchoolPortal />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<ProtectedRoute permission="dashboard.access"><Dashboard /></ProtectedRoute>} />
        <Route path="ordens" element={<ProtectedRoute permission="orders.access"><Orders /></ProtectedRoute>} />
        <Route path="ordens/:id" element={<ProtectedRoute permission="orders.access"><OrderDetail /></ProtectedRoute>} />
        <Route path="equipamentos" element={<ProtectedRoute permission="equipment.access"><Equipment /></ProtectedRoute>} />
        <Route path="laboratorios" element={<ProtectedRoute permission="laboratories.access"><Laboratories /></ProtectedRoute>} />
        <Route path="laboratorios/:id" element={<ProtectedRoute permission="laboratories.access"><LaboratoryDetail /></ProtectedRoute>} />
        {/* Kits agora vive dentro da página de Equipamentos (aba). Mantém a rota
            antiga redirecionando para não quebrar links salvos. */}
        <Route path="kits" element={<Navigate to="/equipamentos" replace />} />
        <Route path="equipamentos/:id" element={<ProtectedRoute permission="equipment.access"><EquipmentDetail /></ProtectedRoute>} />
        <Route path="escolas" element={<ProtectedRoute permission="schools.access"><Schools /></ProtectedRoute>} />
        <Route path="internet" element={<ProtectedRoute permission="internet.access"><InternetRequests /></ProtectedRoute>} />
        <Route path="chat" element={<ProtectedRoute permission="chat.access"><Chat /></ProtectedRoute>} />
        <Route path="perfil" element={<ProtectedRoute permission="profile.access"><Profile /></ProtectedRoute>} />
        <Route path="relatorios" element={<ProtectedRoute permission="reports.access"><Reports /></ProtectedRoute>} />
        <Route path="usuarios" element={<ProtectedRoute permission="users.access"><Users /></ProtectedRoute>} />
        <Route path="configuracoes/:section?" element={<ProtectedRoute permission="settings.access"><Settings /></ProtectedRoute>} />
        <Route path="atendimento-gestorweb" element={<ProtectedRoute permission="support.access"><StaffSupport /></ProtectedRoute>} />
        <Route path="atendimento-gestorweb/chamados/:ticketId" element={<ProtectedRoute permission="support.access"><StaffSupport /></ProtectedRoute>} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </div>
  );
}
