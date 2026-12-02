/* eslint-disable */
import React, { useState, useEffect } from 'react';
import api from '../../api/axios';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const ArchivoDashboard = () => {
    const userStr = localStorage.getItem('user');
    const user = userStr ? JSON.parse(userStr) : { nombre_completo: 'Usuario Archivo', rol: 'Archivo', sede_id: null };

    const esAdmin = user.rol === 'Admin';
    // Si es Archivo, queda amarrado a su sede_id. Si es Admin, empieza viendo 'todas'.
    const sedeInicial = esAdmin ? 'todas' : (user.sede_id ? String(user.sede_id) : 'todas');

    const [sedeFiltro, setSedeFiltro] = useState(sedeInicial);
    const [solicitudes, setSolicitudes] = useState([]);
    const [filtroTexto, setFiltroTexto] = useState('');
    const [tabActiva, setTabActiva] = useState('ingreso'); // 'ingreso' | 'salida' | 'historial'
    const [subiendoArchivo, setSubiendoArchivo] = useState(false);

    const obtenerNombreSede = (id, nombreTexto) => {
        if (nombreTexto) return nombreTexto;
        if (Number(id) === 1) return 'Florencia';
        if (Number(id) === 2) return 'Popayán';
        return 'General';
    };

    const nombreSedeUsuario = Number(user.sede_id) === 1 ? 'Florencia' : Number(user.sede_id) === 2 ? 'Popayán' : 'Todas las Sedes';

    const cargarDatos = async () => {
        try {
            // Enviamos sede_id al backend para optimizar la consulta
            const res = await api.get(`/admin/solicitudes/todas?sede_id=${sedeFiltro}`);
            const dataSegura = Array.isArray(res.data) ? res.data : [];

            // DOBLE CANDADO DE SEGURIDAD POR SEDE:
            // Garantiza que cada sede vea estrictamente sus vehículos incluso si el backend devuelve todos
            const dataFiltradaPorSede = dataSegura.filter(s => {
                if (sedeFiltro === 'todas') return true;

                // Verificación por ID numérico de sede (si viene en el objeto)
                if (s.sede_id !== undefined && s.sede_id !== null) {
                    return String(s.sede_id) === String(sedeFiltro);
                }

                // Verificación de respaldo por nombre de sede (Florencia = 1, Popayán = 2)
                const nombreSedeTicket = (s.nombre_sede || s.sede || '').toLowerCase();
                if (String(sedeFiltro) === '1') return nombreSedeTicket.includes('florencia');
                if (String(sedeFiltro) === '2') return nombreSedeTicket.includes('popay');
                return true;
            });

            setSolicitudes(dataFiltradaPorSede);
        } catch (error) {
            console.error('Error cargando datos de archivo:', error);
            setSolicitudes([]);
        }
    };

    useEffect(() => {
        cargarDatos();
    }, [sedeFiltro]);

    // --- LÓGICA DE PDF INTERNO ---
    const generarOrdenAutorizadaPDF = (solicitud) => {
        const sedeOrigen = obtenerNombreSede(solicitud.sede_id, solicitud.nombre_sede);
        const nombreDestino = solicitud.nombre_quien_recibe || 'TALLER AUTORIZADO';

        const doc = new jsPDF({ format: 'letter' });
        doc.setFontSize(14); doc.setFont('helvetica', 'bold');
        doc.text('IPS MUTUAL SAS', 196, 14, { align: 'right' });
        doc.setFontSize(9); doc.setFont('helvetica', 'normal');
        doc.text('NIT: 901274906', 196, 19, { align: 'right' });
        doc.text('Dir: Calle 21N # 8-48 Ciudad Jardín', 196, 24, { align: 'right' });
        doc.text('Cel: 318 045 0369', 196, 29, { align: 'right' });
        doc.setLineWidth(0.5); doc.line(14, 33, 196, 33);
        doc.setFontSize(12); doc.setFont('helvetica', 'bold');
        doc.text('ORDEN DE SERVICIO Y REMISIÓN', 105, 40, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`ID Solicitud: #${solicitud.id}`, 14, 46);
        doc.setFont('helvetica', 'normal');
        doc.text(`Fecha: ${new Date().toLocaleDateString()}`, 196, 46, { align: 'right' });

        autoTable(doc, {
            startY: 50,
            head: [['Detalle', 'Información']],
            body: [
                ['Taller / Proveedor', nombreDestino],
                ['Placa del Vehículo', solicitud.placa_vehiculo || 'N/A'],
                ['Sede Origen', sedeOrigen],
                ['Conductor', solicitud.nombre_conductor || 'N/A'],
                ['Falla Reportada', solicitud.necesidad_reportada || 'N/A'],
                ['Diagnóstico', solicitud.diagnostico_taller || 'N/A']
            ],
            theme: 'striped', headStyles: { fillColor: [44, 62, 80] }, styles: { fontSize: 9 }
        });

        let finalY = doc.lastAutoTable.finalY + 25;
        doc.line(14, finalY, 60, finalY);
        if (solicitud.firma_taller_diagnostico) doc.addImage(solicitud.firma_taller_diagnostico, 'PNG', 14, finalY - 14, 35, 12);
        doc.setFontSize(8); doc.text('Técnico (Diagnóstico)', 14, finalY + 4);

        doc.line(75, finalY, 121, finalY);
        if (solicitud.firma_coordinacion_aprobacion) doc.addImage(solicitud.firma_coordinacion_aprobacion, 'PNG', 75, finalY - 14, 35, 12);
        doc.text('Coordinación (Aprueba)', 75, finalY + 4);

        doc.line(135, finalY, 196, finalY);
        if (solicitud.firma_proveedor_externo) {
            doc.addImage(solicitud.firma_proveedor_externo, 'PNG', 135, finalY - 14, 35, 12);
            doc.text(`Recibió: ${solicitud.nombre_quien_recibe}`, 135, finalY + 4);
        } else {
            doc.text('Firma / Sello Taller Receptor', 135, finalY + 4);
        }

        doc.save(`Remision_${solicitud.placa_vehiculo}_ID${solicitud.id}.pdf`);
    };

    // --- COMPONENTE DE TARJETA COLAPSABLE ---
    const TarjetaSolicitud = ({ s, isHistorial }) => {
        const [fileIngreso, setFileIngreso] = useState(null);
        const [fileSalida, setFileSalida] = useState(null);

        const handleUploadIngreso = async () => {
            if (!fileIngreso) return alert("Seleccione el documento de ingreso.");
            setSubiendoArchivo(true);
            const formData = new FormData();
            formData.append('evidencia', fileIngreso);
            try {
                await api.put(`/solicitudes/archivo/subir-ingreso/${s.id}`, formData);
                alert("Documento de ingreso subido con éxito.");
                cargarDatos();
            } catch (error) { console.error(error); alert("Error al subir ingreso."); }
            finally { setSubiendoArchivo(false); }
        };

        const handleUploadSalidaYCerrar = async () => {
            if (!fileSalida) return alert("Seleccione el documento de salida.");
            if (!s.url_doc_ingreso) return alert("Debe subir el documento de ingreso primero.");

            setSubiendoArchivo(true);
            const formData = new FormData();
            formData.append('evidencia', fileSalida);
            try {
                await api.put(`/solicitudes/archivo/subir-salida-cierre/${s.id}`, formData);
                alert("Proceso cerrado definitivamente.");
                cargarDatos();
            } catch (error) { console.error(error); alert("Error al subir salida."); }
            finally { setSubiendoArchivo(false); }
        };

        const fechaAuditoria = s.fecha_recepcion_taller || s.hora_ingreso_taller || s.fecha_creacion;
        const sedeEtiqueta = obtenerNombreSede(s.sede_id, s.nombre_sede);

        return (
            <details style={{ backgroundColor: 'white', border: '1px solid #e0e0e0', borderRadius: '10px', marginBottom: '10px', boxShadow: '0 1px 3px rgba(0,0,0,0.04)', overflow: 'hidden' }}>
                <summary style={{ padding: '14px 15px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fafafa', outline: 'none', gap: '10px' }}>
                    <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '1.05rem', color: '#222' }}>{s.placa_vehiculo}</strong>
                            <span style={{ color: '#888', fontSize: '0.85rem' }}>| ID #{s.id}</span>
                            <span style={{ backgroundColor: '#ede7f6', color: '#5e35b1', padding: '2px 8px', borderRadius: '10px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                📍 {sedeEtiqueta}
                            </span>
                        </div>
                        <div style={{ fontSize: '0.85rem', color: '#666', marginTop: '4px' }}>
                            {s.nombre_vehiculo} • Estado: <b>{s.estado}</b>
                            {fechaAuditoria && ` • Radicado: ${new Date(fechaAuditoria).toLocaleDateString('es-CO')}`}
                        </div>
                    </div>
                    <div>
                        {!s.url_doc_ingreso && !isHistorial && <span style={{ backgroundColor: '#fff3e0', color: '#e65100', padding: '5px 10px', borderRadius: '15px', fontSize: '0.75rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>Falta Ingreso</span>}
                        {s.url_doc_ingreso && !isHistorial && <span style={{ backgroundColor: '#e3f2fd', color: '#1565c0', padding: '5px 10px', borderRadius: '15px', fontSize: '0.75rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>Esperando Salida</span>}
                        {isHistorial && <span style={{ backgroundColor: '#e8f5e9', color: '#2e7d32', padding: '5px 10px', borderRadius: '15px', fontSize: '0.75rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>Completado</span>}
                    </div>
                </summary>

                <div style={{ padding: '18px', borderTop: '1px solid #eee' }}>
                    {/* 1. DOCUMENTO DE INGRESO */}
                    <div style={{ backgroundColor: '#f9f9f9', border: '1px solid #e0e0e0', padding: '15px', marginBottom: '15px', borderRadius: '8px' }}>
                        <h4 style={{ margin: '0 0 10px 0', color: '#0288d1', fontSize: '0.95rem' }}>1. Soportes de Ingreso al Taller</h4>
                        {s.url_doc_ingreso ? (
                            <p style={{ color: '#2e7d32', margin: 0, fontWeight: 'bold', fontSize: '0.9rem' }}>
                                ✅ Ingreso Registrado <a href={s.url_doc_ingreso} target="_blank" rel="noreferrer" style={{ marginLeft: '10px', color: '#0288d1' }}>📄 Ver Documento</a>
                            </p>
                        ) : (
                            !isHistorial && (
                                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <input type="file" onChange={(e) => setFileIngreso(e.target.files[0])} accept=".pdf,image/*" style={{ flex: 1, padding: '8px', border: '1px solid #ccc', borderRadius: '6px', minWidth: '200px' }} />
                                    <button onClick={handleUploadIngreso} disabled={subiendoArchivo} style={{ backgroundColor: '#0288d1', color: 'white', padding: '10px 15px', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
                                        {subiendoArchivo ? 'Subiendo...' : 'Subir Ingreso'}
                                    </button>
                                </div>
                            )
                        )}
                    </div>

                    {/* 2. DOCUMENTO DE SALIDA Y CIERRE */}
                    <div style={{ backgroundColor: s.url_doc_ingreso ? '#fff3e0' : '#f5f5f5', border: '1px solid #ffe0b2', padding: '15px', borderRadius: '8px', opacity: s.url_doc_ingreso ? 1 : 0.6 }}>
                        <h4 style={{ margin: '0 0 10px 0', color: '#e65100', fontSize: '0.95rem' }}>2. Soportes de Salida / Factura y Cierre Definitivo</h4>
                        {(s.url_doc_salida || s.url_evidencia_externa) ? (
                            <p style={{ color: '#e65100', margin: 0, fontWeight: 'bold', fontSize: '0.9rem' }}>
                                ✅ Salida Registrada <a href={s.url_doc_salida || s.url_evidencia_externa} target="_blank" rel="noreferrer" style={{ marginLeft: '10px', color: '#e65100' }}>📄 Ver Documento</a>
                            </p>
                        ) : (
                            !isHistorial && (
                                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                                    <input type="file" onChange={(e) => setFileSalida(e.target.files[0])} accept=".pdf,image/*" disabled={!s.url_doc_ingreso} style={{ flex: 1, padding: '8px', border: '1px solid #ccc', borderRadius: '6px', minWidth: '200px' }} />
                                    <button onClick={handleUploadSalidaYCerrar} disabled={!s.url_doc_ingreso || subiendoArchivo} style={{ backgroundColor: s.url_doc_ingreso ? '#2e7d32' : '#9e9e9e', color: 'white', padding: '10px 15px', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: s.url_doc_ingreso ? 'pointer' : 'not-allowed' }}>
                                        {subiendoArchivo ? 'Cerrando...' : 'Subir Salida y Finalizar'}
                                    </button>
                                </div>
                            )
                        )}
                    </div>

                    {/* 3. PDF INTERNO */}
                    <div style={{ marginTop: '15px', borderTop: '1px dashed #ccc', paddingTop: '15px', textAlign: 'center' }}>
                        <button onClick={() => generarOrdenAutorizadaPDF(s)} style={{ backgroundColor: 'transparent', color: '#2e7d32', border: '1px solid #2e7d32', padding: '8px 15px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
                            📄 Descargar Orden Autorizada del Sistema (PDF)
                        </button>
                    </div>
                </div>
            </details>
        );
    };

    // --- FILTRADO DE BÚSQUEDA Y PESTAÑAS ---
    const solicitudesFiltradas = solicitudes.filter(s =>
        (s.placa_vehiculo && s.placa_vehiculo.toLowerCase().includes(filtroTexto.toLowerCase())) ||
        (s.id && s.id.toString().includes(filtroTexto)) ||
        (s.nombre_vehiculo && s.nombre_vehiculo.toLowerCase().includes(filtroTexto.toLowerCase()))
    );

    const pendientesIngreso = solicitudesFiltradas.filter(s =>
        ['En Reparación', 'Listo para Entrega', 'Pendiente de Cierre', 'Pendiente de Archivo'].includes(s.estado) && !s.url_doc_ingreso
    );

    const pendientesSalida = solicitudesFiltradas.filter(s =>
        ['En Reparación', 'Listo para Entrega', 'Pendiente de Cierre', 'Pendiente de Archivo'].includes(s.estado) && s.url_doc_ingreso
    );

    const historialCerrado = solicitudesFiltradas.filter(s =>
        s.estado === 'Proceso Finalizado'
    );

    let listaActual = [];
    if (tabActiva === 'ingreso') listaActual = pendientesIngreso;
    if (tabActiva === 'salida') listaActual = pendientesSalida;
    if (tabActiva === 'historial') listaActual = historialCerrado;

    return (
        <main style={{ width: '100%', maxWidth: '1000px', margin: '0 auto', padding: esAdmin ? '0' : '15px', backgroundColor: '#f4f7f6', minHeight: esAdmin ? 'auto' : '100vh', boxSizing: 'border-box' }}>
            
            <header style={{ backgroundColor: 'white', padding: '15px 20px', borderRadius: '12px', boxShadow: '0 2px 5px rgba(0,0,0,0.05)', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                    <h2 style={{ margin: 0, fontSize: '1.35rem', color: '#e65100' }}>
                        Módulo de Recepción y Cierre Documental {!esAdmin && `— Sede ${nombreSedeUsuario}`}
                    </h2>
                    <span style={{ fontSize: '0.85rem', color: '#666' }}>
                        Responsable: <strong>{user.nombre_completo || user.nombre || 'Archivo'}</strong> | Sede asignada: <strong>{nombreSedeUsuario}</strong>
                    </span>
                </div>

                {/* Si entra un Admin, puede alternar entre Florencia y Popayán; si es rol Archivo, ve fija su sede */}
                {esAdmin ? (
                    <div>
                        <select
                            value={sedeFiltro}
                            onChange={(e) => setSedeFiltro(e.target.value)}
                            style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid #ccc', fontWeight: 'bold', backgroundColor: '#fff3e0', color: '#e65100' }}
                        >
                            <option value="todas">🌎 Ver Todas las Sedes</option>
                            <option value="2">🏙️ Sede Popayán</option>
                            <option value="1">🌴 Sede Florencia</option>
                        </select>
                    </div>
                ) : (
                    <span style={{ backgroundColor: '#fff3e0', color: '#e65100', padding: '6px 14px', borderRadius: '20px', fontWeight: 'bold', fontSize: '0.85rem' }}>
                        📍 Bandeja Exclusiva: {nombreSedeUsuario}
                    </span>
                )}
            </header>

            <article style={{ backgroundColor: 'white', padding: '20px', borderRadius: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
                
                {/* BARRA DE BÚSQUEDA */}
                <div style={{ marginBottom: '18px' }}>
                    <input
                        type="search"
                        placeholder="🔍 Buscar placa (ej. IZC151), vehículo o ID del ticket..."
                        value={filtroTexto}
                        onChange={(e) => setFiltroTexto(e.target.value)}
                        style={{ width: '100%', padding: '12px 15px', borderRadius: '8px', border: '1px solid #ccc', fontSize: '0.95rem', boxSizing: 'border-box', backgroundColor: '#f9f9f9' }}
                    />
                </div>

                {/* PESTAÑAS */}
                <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '2px solid #eee', paddingBottom: '10px', overflowX: 'auto' }}>
                    <button
                        onClick={() => setTabActiva('ingreso')}
                        style={{ flex: 1, padding: '10px 15px', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: tabActiva === 'ingreso' ? '#e65100' : '#f5f5f5', color: tabActiva === 'ingreso' ? 'white' : '#555' }}
                    >
                        📝 Falta Ingreso ({pendientesIngreso.length})
                    </button>
                    <button
                        onClick={() => setTabActiva('salida')}
                        style={{ flex: 1, padding: '10px 15px', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: tabActiva === 'salida' ? '#1565c0' : '#f5f5f5', color: tabActiva === 'salida' ? 'white' : '#555' }}
                    >
                        ⏳ Esperando Salida ({pendientesSalida.length})
                    </button>
                    <button
                        onClick={() => setTabActiva('historial')}
                        style={{ flex: 1, padding: '10px 15px', border: 'none', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap', backgroundColor: tabActiva === 'historial' ? '#2e7d32' : '#f5f5f5', color: tabActiva === 'historial' ? 'white' : '#555' }}
                    >
                        📁 Historial Cerrados ({historialCerrado.length})
                    </button>
                </div>

                {/* LISTA DE EXPEDIENTES */}
                <div>
                    {listaActual.length > 0 ? listaActual.map(s => (
                        <TarjetaSolicitud key={s.id} s={s} isHistorial={tabActiva === 'historial'} />
                    )) : (
                        <div style={{ textAlign: 'center', padding: '40px', backgroundColor: '#f9f9f9', borderRadius: '12px' }}>
                            <p style={{ color: '#888', fontSize: '1.05rem', margin: 0 }}>
                                {filtroTexto ? 'No se encontraron expedientes con esa búsqueda en esta sede.' : '🎉 No hay expedientes pendientes en esta bandeja.'}
                            </p>
                        </div>
                    )}
                </div>

            </article>
        </main>
    );
};

export default ArchivoDashboard;