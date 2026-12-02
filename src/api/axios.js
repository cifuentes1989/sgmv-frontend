import axios from 'axios';

const instance = axios.create({
  baseURL: 'https://sgmv-backend.onrender.com/api',
});

instance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers['x-auth-token'] = token;
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let redirigiendoPorSesion = false;

instance.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const urlPeticion = error.config?.url || '';
    const esRutaLogin = urlPeticion.includes('/auth') || urlPeticion.includes('/login');

    if (status === 401 && !esRutaLogin && !window.location.pathname.includes('/login')) {
      if (!redirigiendoPorSesion) {
        redirigiendoPorSesion = true;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        alert('🔒 Tu sesión ha expirado por seguridad. Por favor, inicia sesión nuevamente.');
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

export default instance;