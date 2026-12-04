/* eslint-disable */
import React, { useState, useEffect, useRef, useContext } from 'react';
import AuthContext from '../../context/AuthContext';
import api from '../../api/axios';
import SignatureCanvas from 'react-signature-canvas';

const NuevaSolicitudForm = ({ onSolicitudCreada }) => {
  const authContext = useContext(AuthContext);
  const contextUser = authContext?.user || {};

  let storedUser = {};
  try {
    const raw = localStorage.getItem('user');
    if (raw) storedUser = JSON.parse(raw);
  } catch (e) {
    storedUser = {};
  }

  const sedeConductor = contextUser.sede_id || storedUser.sede_id || null;

  const [vehiculos, setVehiculos] = useState([]);
  const [cargandoVehiculos, setCargandoVehiculos] = useState(true);
  const [idVehiculo, setIdVehiculo] = useState('');
  const [necesidad, setNecesidad] = useState('');
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' });
  const [enviando, setEnviando] = useState(false); // Candado anti-doble clic

  const sigCanvas = useRef(null);

  useEffect(() => {
    const fetchVehiculos = async () => {
      try {
        setCargandoVehiculos(true);
        const res = await api.get('/vehiculos');
        const lista = Array.isArray(res.data) ? res.data : [];

        // Filtramos por la sede del conductor para evitar errores de asignación cruzada
        const filtrados = sedeConductor
          ? lista.filter(v => !v.sede_id || String(v.sede_id) === String(sedeConductor))
          : lista;

        setVehiculos(filtrados);
      } catch (error) {
        console.error('Error al cargar vehículos', error);
        setMensaje({ texto: 'No se pudo cargar la lista de vehículos. Verifica tu señal.', tipo: 'error' });
      } finally {
        setCargandoVehiculos(false);
      }
    };
    fetchVehiculos();
  }, [sedeConductor]);

  const agregarMotivoRapido = (motivo) => {
    if (enviando) return;
    setNecesidad(prev => (prev.trim() ? `${prev.trim()}, ${motivo}` : motivo));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Si ya hay una petición en vuelo, ignoramos cualquier clic adicional
    if (enviando) return;

    if (!idVehiculo) {
      return setMensaje({ texto: '⚠️ Debes seleccionar un vehículo de la lista.', tipo: 'error' });
    }
    if (!necesidad.trim() || necesidad.trim().length < 5) {
      return setMensaje({ texto: '⚠️ Describe brevemente la falla o necesidad del vehículo.', tipo: 'error' });
    }
    if (!sigCanvas.current || sigCanvas.current.isEmpty()) {
      return setMensaje({ texto: '⚠️ La firma digital del conductor es obligatoria.', tipo: 'error' });
    }

    setEnviando(true);
    setMensaje({ texto: '', tipo: '' });

    const firma_conductor_solicitud = sigCanvas.current.toDataURL();

    try {
      await api.post('/solicitudes', {
        id_vehiculo: idVehiculo,
        necesidad: necesidad.trim(),
        firma_conductor_solicitud
      });

      setMensaje({ texto: '✅ ¡Solicitud registrada con éxito!', tipo: 'exito' });
      setIdVehiculo('');
      setNecesidad('');
      sigCanvas.current.clear();

      if (onSolicitudCreada) {
        onSolicitudCreada();
      }
    } catch (error) {
      console.error('Error creando solicitud:', error);
      setMensaje({
        texto: error.response?.data?.msg || '❌ Error al enviar la solicitud. Intenta nuevamente.',
        tipo: 'error'
      });
      setEnviando(false); // Solo liberamos el botón si hubo error para que pueda reintentar
    }
  };

  return (
    <div style={{ fontFamily: 'inherit' }}>
      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: '15px', borderBottom: '1px solid #eee', paddingBottom: '10px' }}>
          <h4 style={{ margin: '0 0 4px 0', color: '#0288d1' }}>📝 Registrar Nueva Solicitud</h4>
          <p style={{ margin: 0, fontSize: '0.85rem', color: '#666' }}>
            Selecciona el vehículo y describe la novedad presentada.
          </p>
        </div>

        {/* MENSAJE DE ALERTA O ÉXITO */}
        {mensaje.texto && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              marginBottom: '15px',
              fontWeight: 'bold',
              fontSize: '0.9rem',
              backgroundColor: mensaje.tipo === 'exito' ? '#e8f5e9' : '#ffebee',
              color: mensaje.tipo === 'exito' ? '#2e7d32' : '#c62828',
              border: `1px solid ${mensaje.tipo === 'exito' ? '#a5d6a7' : '#ef9a9a'}`
            }}
          >
            {mensaje.texto}
          </div>
        )}

        {/* SELECTOR DE VEHÍCULO */}
        <label htmlFor="vehiculo" style={{ display: 'block', fontWeight: 'bold', marginBottom: '6px', fontSize: '0.9rem', color: '#333' }}>
          🚑 Vehículo:
        </label>
        <select
          id="vehiculo"
          value={idVehiculo}
          disabled={enviando || cargandoVehiculos}
          onChange={(e) => setIdVehiculo(e.target.value)}
          required
          style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ccc', marginBottom: '15px', fontSize: '0.95rem', backgroundColor: '#fafafa', boxSizing: 'border-box' }}
        >
          <option value="">
            {cargandoVehiculos ? 'Cargando vehículos...' : '-- Selecciona tu vehículo --'}
          </option>
          {vehiculos.map((v) => (
            <option key={v.id} value={v.id}>
              {v.placa} — {v.nombre}
            </option>
          ))}
        </select>

        {/* DESCRIPCIÓN CON ETIQUETAS RÁPIDAS */}
        <label htmlFor="necesidad" style={{ display: 'block', fontWeight: 'bold', marginBottom: '6px', fontSize: '0.9rem', color: '#333' }}>
          🔧 Necesidad o Falla Reportada:
        </label>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
          {['Cambio de Aceite', 'Revisión de Frenos', 'Llantas', 'Ruido en Motor', 'Luces / Eléctrico', 'Aire Acondicionado', 'Suspensión'].map(tag => (
            <span
              key={tag}
              onClick={() => agregarMotivoRapido(tag)}
              style={{ backgroundColor: '#e1f5fe', color: '#0277bd', padding: '5px 10px', borderRadius: '15px', fontSize: '0.78rem', fontWeight: 'bold', cursor: enviando ? 'not-allowed' : 'pointer', border: '1px solid #b3e5fc' }}
            >
              + {tag}
            </span>
          ))}
        </div>

        <textarea
          id="necesidad"
          value={necesidad}
          disabled={enviando}
          onChange={(e) => setNecesidad(e.target.value)}
          rows="3"
          placeholder="Ej: Se escucha un ruido extraño al frenar en la rueda delantera..."
          required
          style={{ width: '100%', padding: '12px', borderRadius: '8px', border: '1px solid #ccc', marginBottom: '15px', fontSize: '0.95rem', fontFamily: 'inherit', boxSizing: 'border-box' }}
        />

        {/* FIRMA DIGITAL */}
        <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '6px', fontSize: '0.9rem', color: '#333' }}>
          ✍️ Firma del Conductor:
        </label>
        <div style={{ border: '2px dashed #999', borderRadius: '8px', width: '100%', maxWidth: '300px', height: '150px', backgroundColor: 'white', margin: '0 auto 10px auto', display: 'flex', justifyContent: 'center' }}>
          <SignatureCanvas ref={sigCanvas} canvasProps={{ width: 300, height: 150, className: 'sigCanvas' }} />
        </div>

        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <button
            type="button"
            disabled={enviando}
            onClick={() => sigCanvas.current?.clear()}
            style={{ padding: '6px 14px', backgroundColor: '#eeeeee', color: '#333', border: 'none', borderRadius: '6px', fontSize: '0.85rem', fontWeight: 'bold', cursor: 'pointer' }}
          >
            Borrar Firma
          </button>
        </div>

        {/* BOTÓN DE ENVÍO BLINDADO CONTRA DOBLE CLIC */}
        <button
          type="submit"
          disabled={enviando}
          style={{
            width: '100%',
            padding: '14px',
            backgroundColor: enviando ? '#9e9e9e' : '#2e7d32',
            color: 'white',
            border: 'none',
            borderRadius: '10px',
            fontSize: '1.05rem',
            fontWeight: 'bold',
            cursor: enviando ? 'not-allowed' : 'pointer',
            boxShadow: enviando ? 'none' : '0 4px 6px rgba(46, 125, 50, 0.25)'
          }}
        >
          {enviando ? '⏳ Enviando solicitud, por favor espere...' : '🚀 Enviar Solicitud'}
        </button>
      </form>
    </div>
  );
};

export default NuevaSolicitudForm;