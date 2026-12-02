/* eslint-disable */
import React, { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import AuthContext from '../context/AuthContext';
import ConductorDashboard from '../components/conductor/ConductorDashboard';
import TallerDashboard from '../components/taller/TallerDashboard';
import CoordinacionDashboard from '../components/coordinacion/CoordinacionDashboard';
import AdminDashboard from '../components/admin/AdminDashboard';
import ArchivoDashboard from '../components/archivo/ArchivoDashboard';
import NotificationBell from '../components/NotificationBell';

const DashboardPage = () => {
  const { user, logout } = useContext(AuthContext);

  if (!user) {
    return <Navigate to="/login" />;
  }

  // Respaldo seguro desde localStorage por si el token JWT en AuthContext no incluye nombre_completo
  let storedUser = {};
  try {
    const rawUser = localStorage.getItem('user');
    if (rawUser) storedUser = JSON.parse(rawUser);
  } catch (e) {
    storedUser = {};
  }

  const nombreMostrar =
    user.nombre_completo ||
    user.nombre ||
    storedUser.nombre_completo ||
    storedUser.nombre ||
    user.email ||
    storedUser.email ||
    'Usuario';

  const sedeId = user.sede_id || storedUser.sede_id;
  const nombreSede =
    Number(sedeId) === 1 ? 'Florencia' : Number(sedeId) === 2 ? 'Popayán' : null;

  const renderDashboardByRole = () => {
    switch (user.rol) {
      case 'Conductor':
        return <ConductorDashboard />;
      case 'Taller':
        return <TallerDashboard />;
      case 'Coordinacion':
        return <CoordinacionDashboard />;
      case 'Admin':
        return <AdminDashboard />;
      case 'Archivo':
        return <ArchivoDashboard />;
      default:
        return <div>Rol de usuario no reconocido.</div>;
    }
  };

  return (
    <div>
      <header className="container">
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <img src="/logo.png" alt="Logo de la Empresa" style={{ maxWidth: '180px' }} />
        </div>
      </header>

      <div className="container" style={{ marginTop: '-2rem' }}>
        <article>
          <header>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '15px' }}>
              <hgroup style={{ marginBottom: '0' }}>
                <h1 style={{ marginBottom: '4px' }}>Panel Principal</h1>
                <p style={{ margin: 0 }}>
                  Bienvenido, <strong>{nombreMostrar}</strong>. Tu rol es: <strong>{user.rol}</strong>
                  {nombreSede && <span> • Sede: <strong>{nombreSede}</strong></span>}
                </p>
              </hgroup>

              <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                <NotificationBell />
                <button onClick={logout} className="secondary" style={{ width: 'auto', margin: 0 }}>
                  Cerrar Sesión
                </button>
              </div>
            </div>
          </header>

          {renderDashboardByRole()}
        </article>
      </div>
    </div>
  );
};

export default DashboardPage;