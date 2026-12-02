/* eslint-disable */
import React, { createContext, useState, useEffect } from 'react';
import { jwtDecode } from 'jwt-decode';
import api from '../api/axios';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(localStorage.getItem('token'));

  // Inicializamos el usuario sincrónicamente para evitar parpadeos o redirecciones falsas
  const [user, setUser] = useState(() => {
    const savedToken = localStorage.getItem('token');
    if (!savedToken) return null;
    try {
      const decoded = jwtDecode(savedToken);
      // Si el token ya expiró, limpiamos de inmediato
      if (decoded.exp && decoded.exp * 1000 < Date.now()) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        return null;
      }
      const userData = decoded.user || decoded;
      localStorage.setItem('user', JSON.stringify(userData));
      return userData;
    } catch (e) {
      return null;
    }
  });

  useEffect(() => {
    if (token) {
      try {
        api.defaults.headers.common['x-auth-token'] = token;
        const decoded = jwtDecode(token);

        if (decoded.exp && decoded.exp * 1000 < Date.now()) {
          logout();
          return;
        }

        const userData = decoded.user || decoded;
        // Sincronizamos 'user' en localStorage para que todos los Dashboards lean nombre y sede_id
        localStorage.setItem('user', JSON.stringify(userData));
        setUser(userData);
      } catch (error) {
        console.error('Token inválido:', error);
        logout();
      }
    }
  }, [token]);

  const login = async (email, password) => {
    try {
      const response = await api.post('/auth/login', { email, password });
      const newToken = response.data.token;

      localStorage.setItem('token', newToken);
      api.defaults.headers.common['x-auth-token'] = newToken;

      const decoded = jwtDecode(newToken);
      // Si el backend envía datos extra en response.data.user o dentro del JWT, los unificamos
      const userData = {
        ...(decoded.user || decoded),
        ...(response.data.user || response.data.usuario || {})
      };

      localStorage.setItem('user', JSON.stringify(userData));
      setUser(userData);
      setToken(newToken);

      return true;
    } catch (error) {
      console.error('Error en el login:', error);
      logout();
      return false;
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    delete api.defaults.headers.common['x-auth-token'];
    setUser(null);
    setToken(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;