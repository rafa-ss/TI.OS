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
        <Route index element={<Dashboard />} />
        <Route path="ordens" element={<Orders />} />
        <Route path="ordens/:id" element={<OrderDetail />} />
        <Route path="equipamentos" element={<ProtectedRoute roles={['admin','tecnico']}><Equipment /></ProtectedRoute>} />
        <Route path="laboratorios" element={<ProtectedRoute roles={['admin','tecnico']}><Laboratories /></ProtectedRoute>} />
        <Route path="laboratorios/:id" element={<ProtectedRoute roles={['admin','tecnico']}><LaboratoryDetail /></ProtectedRoute>} />
        {/* Kits agora vive dentro da página de Equipamentos (aba). Mantém a rota
            antiga redirecionando para não quebrar links salvos. */}
        <Route path="kits" element={<Navigate to="/equipamentos" replace />} />
        <Route path="equipamentos/:id" element={<ProtectedRoute roles={['admin','tecnico']}><EquipmentDetail /></ProtectedRoute>} />
        <Route path="escolas" element={<Schools />} />
        <Route path="internet" element={<ProtectedRoute roles={['admin', 'tecnico', 'atendente']}><InternetRequests /></ProtectedRoute>} />
        <Route path="chat" element={<Chat />} />
        <Route path="perfil" element={<Profile />} />
        <Route path="relatorios" element={<ProtectedRoute roles={['admin','tecnico']}><Reports /></ProtectedRoute>} />
        <Route path="usuarios" element={<ProtectedRoute roles={['admin']}><Users /></ProtectedRoute>} />
        <Route path="configuracoes/:section?" element={<Settings />} />
        <Route path="atendimento-gestorweb" element={<ProtectedRoute roles={['admin','tecnico','atendente']}><StaffSupport /></ProtectedRoute>} />
        <Route path="atendimento-gestorweb/chamados/:ticketId" element={<ProtectedRoute roles={['admin','tecnico','atendente']}><StaffSupport /></ProtectedRoute>} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </div>
  );
}
