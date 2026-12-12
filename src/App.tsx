import { useCallback, useEffect, useRef, useState } from 'react';
import {
  generarAudioTerritorioWav,
  generarAudioUltrasonicoDemoWav,
  TERRITORIO_ULTRASONICO_DEMO,
} from './audio/demoSynth';
import { procesarPasajeAudio, validarPasajeJSON } from './audio/pipeline';
import { AdminModal, type BorradorPublicacionBoveda } from './components/AdminModal';
import type { PerfilVistaBoveda } from './components/BarraFlotante';
import { BitacoraIDModal } from './components/BitacoraIDModal';
import { Boveda360 } from './components/Boveda360';
import { PortadaCatalogo } from './components/PortadaCatalogo';
import { Recorrido360Viewer, type RecorridoVisualData } from './components/Recorrido360Viewer';
import type { EstacionRecorrido360 } from './data/recorridosData';
import { TERRITORIOS_SECANO } from './data/territorios';
import {
  cargarCatalogoTerritorial,
  cargarRecorridosCloudflare,
  type SesionAdmin,
} from './services/pasajesApi';
import type {
  FichaEspecie,
  ModoEspectral,
  PasajeJSON,
  ProgresoProcesamiento,
  RecorridoCloudflare,
  SeccionApp,
  TerritorioSecano,
  TipoRegistroPasaje,
} from './types/bioacustica';

export default function App() {
  const [seccionActiva, setSeccionActiva] = useState<SeccionApp>('paisajes');

  const [territorios, setTerritorios] = useState<TerritorioSecano[]>(TERRITORIOS_SECANO);
  const [pasajesD1, setPasajesD1] = useState<TerritorioSecano[]>([]);
  const [recorridosD1, setRecorridosD1] = useState<RecorridoCloudflare[]>([]);
  const [fuenteCatalogo, setFuenteCatalogo] = useState<'d1' | 'local'>('local');

  const [pasajeActivo, setPasajeActivo] = useState<PasajeJSON | null>(null);
  const [perfilBoveda, setPerfilBoveda] = useState<PerfilVistaBoveda>('paisajes');
  const [audioUrlActivo, setAudioUrlActivo] = useState<string | null>(null);
  const [audioBufferActivo, setAudioBufferActivo] = useState<AudioBuffer | null>(null);

  const [recorridoActivo, setRecorridoActivo] = useState<RecorridoVisualData | null>(null);

  const [transicionando, setTransicionando] = useState(false);
  const [procesando, setProcesando] = useState<ProgresoProcesamiento | null>(null);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);

  const [sesionAdmin, setSesionAdmin] = useState<SesionAdmin | null>(null);
  const [adminModalAbierto, setAdminModalAbierto] = useState(false);
  const [bitacoraAbierta, setBitacoraAbierta] = useState(false);
  const [adminModoInicial, setAdminModoInicial] = useState<'pasaje' | 'recorrido'>('pasaje');
  const [borradorPublicacion, setBorradorPublicacion] =
    useState<BorradorPublicacionBoveda | null>(null);

  const objectUrlsRef = useRef<string[]>([]);

  const registrarObjectUrl = (url: string) => {
    objectUrlsRef.current.push(url);
    return url;
  };

  const liberarUrlsPrevias = () => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current = [];
  };

  const refrescarCatalogo = useCallback(async () => {
    const [resCatalogo, recs] = await Promise.all([
      cargarCatalogoTerritorial(),
      cargarRecorridosCloudflare(),
    ]);
    setTerritorios(resCatalogo.territorios);
    setPasajesD1(resCatalogo.pasajesD1);
    setRecorridosD1(recs);
    setFuenteCatalogo(resCatalogo.fuente);
  }, []);

  useEffect(() => {
    void refrescarCatalogo();
    return () => {
      liberarUrlsPrevias();
    };
  }, [refrescarCatalogo]);

  // Acceso oculto de administrador por URL (?admin=1 o #admin) o atajo Ctrl+Shift+A
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1' || window.location.hash === '#admin') {
      setAdminModalAbierto(true);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setBorradorPublicacion(null);
        setAdminModoInicial('pasaje');
        setAdminModalAbierto((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const sesionAdminVigente =
    sesionAdmin && sesionAdmin.expiresAt > Date.now() ? sesionAdmin : null;

  const entrarEnBoveda = useCallback(
    (
      pasaje: PasajeJSON,
      urlAudio: string | null,
      bufferAudio: AudioBuffer | null = null,
      perfil: PerfilVistaBoveda = 'paisajes',
    ) => {
      setTransicionando(true);
      window.setTimeout(() => {
        setRecorridoActivo(null);
        setPerfilBoveda(perfil);
        setPasajeActivo(pasaje);
        setAudioUrlActivo(urlAudio);
        setAudioBufferActivo(bufferAudio);
        setProcesando(null);
        setTransicionando(false);
      }, 240);
    },
    [],
  );

  const entrarEnRecorrido = useCallback((recorrido: RecorridoVisualData) => {
    setTransicionando(true);
    window.setTimeout(() => {
      setPasajeActivo(null);
      setAudioUrlActivo(null);
      setAudioBufferActivo(null);
      setRecorridoActivo(recorrido);
      setProcesando(null);
      setTransicionando(false);
    }, 240);
  }, []);

  const abrirTerritorio = useCallback(
    async (territorio: TerritorioSecano, perfil: 'paisajes' | 'estudio' = 'paisajes') => {
      setErrorMensaje(null);
      try {
        if (territorio.jsonR2Key && territorio.audioR2Key) {
          setProcesando({
            etapa: 'decodificando',
            progreso: 0.35,
            detalle: `Descargando cartografía de ${territorio.localidad} desde R2…`,
          });
          const resJson = await fetch(`/api/media/${encodeURIComponent(territorio.jsonR2Key)}`);
          if (resJson.ok) {
            const rawJson = await resJson.json();
            const validado = validarPasajeJSON(rawJson);
            if (territorio.tipoRegistro === 'especie') {
              validado.tipoRegistro = 'especie';
              validado.especiePrincipal = validado.especiePrincipal ?? territorio.fichaEspecie;
            }
            const audioEndpoint = `/api/media/${encodeURIComponent(territorio.audioR2Key)}`;
            let decodedBuffer: AudioBuffer | null = null;
            try {
              const resAudio = await fetch(audioEndpoint);
              if (resAudio.ok) {
                const rawAudio = await resAudio.arrayBuffer();
                const AudioCtx =
                  window.AudioContext ||
                  (window as unknown as { webkitAudioContext: typeof AudioContext })
                    .webkitAudioContext;
                const ctx = new AudioCtx();
                decodedBuffer = await ctx.decodeAudioData(rawAudio);
                ctx.close().catch(() => {});
              }
            } catch {
              decodedBuffer = null;
            }
            liberarUrlsPrevias();
            const perfilFinal: PerfilVistaBoveda =
              validado.modoEspectral === 'ultrasonico' ||
              territorio.modoEspectral === 'ultrasonico'
                ? 'ultrasonico'
                : perfil;
            entrarEnBoveda(validado, audioEndpoint, decodedBuffer, perfilFinal);
            return;
          }
        }

        setProcesando({
          etapa: 'decodificando',
          progreso: 0.05,
          detalle: `Generando paisaje acústico de ${territorio.localidad}…`,
        });

        await new Promise((r) => setTimeout(r, 20));
        const { audioBuffer, objectUrl, eventosProgramados } = generarAudioTerritorioWav(territorio);

        const pasaje = await procesarPasajeAudio(audioBuffer, {
          id: territorio.id,
          titulo: territorio.titulo,
          localidad: territorio.localidad,
          descripcion: territorio.descripcion,
          especiesReferencia: territorio.especies,
          eventosProgramados,
          onProgress: (estado) => setProcesando(estado),
        });

        liberarUrlsPrevias();
        registrarObjectUrl(objectUrl);
        const perfilFinal: PerfilVistaBoveda =
          territorio.modoEspectral === 'ultrasonico' ? 'ultrasonico' : perfil;
        entrarEnBoveda(pasaje, objectUrl, audioBuffer, perfilFinal);
      } catch (err) {
        setProcesando(null);
        setErrorMensaje(
          err instanceof Error
            ? err.message
            : 'No se pudo procesar el pasaje territorial seleccionado.',
        );
      }
    },
    [entrarEnBoveda],
  );

  const procesarAudioSubido = useCallback(
    async ({
      audioFile,
      titulo,
      localidad,
      descripcion,
      onnxFile,
      modoEspectral = 'audible',
      perfilDestino = 'estudio',
    }: {
      audioFile: File;
      titulo: string;
      localidad: string;
      descripcion: string;
      onnxFile: File | null;
      modoEspectral?: ModoEspectral;
      perfilDestino?: 'estudio' | 'ultrasonico';
    }) => {
      setErrorMensaje(null);
      try {
        setProcesando({
          etapa: 'decodificando',
          progreso: 0.04,
          detalle: `Leyendo archivo ${audioFile.name}…`,
        });

        const [audioBufferRaw, modelBuffer] = await Promise.all([
          audioFile.arrayBuffer(),
          onnxFile ? onnxFile.arrayBuffer() : Promise.resolve(null),
        ]);

        const territorioRef = territorios.find(
          (t) => t.localidad.toLowerCase() === localidad.toLowerCase(),
        );

        let decodedAudioBuffer: AudioBuffer | null = null;
        const esUltra = modoEspectral === 'ultrasonico';
        const pasaje = await procesarPasajeAudio(audioBufferRaw, {
          id: `${esUltra ? 'ultra' : 'local'}-${Date.now()}`,
          titulo,
          localidad,
          descripcion,
          especiesReferencia: territorioRef?.especies ?? TERRITORIOS_SECANO[0].especies,
          customModelBuffer: esUltra ? null : modelBuffer,
          modoEspectral,
          preservarSampleRateNativo: esUltra,
          onProgress: (estado) => setProcesando(estado),
          onAudioDecoded: (buf) => {
            decodedAudioBuffer = buf;
          },
        });

        liberarUrlsPrevias();
        const url = registrarObjectUrl(URL.createObjectURL(audioFile));
        entrarEnBoveda(pasaje, url, decodedAudioBuffer, perfilDestino);
      } catch (err) {
        setProcesando(null);
        setErrorMensaje(
          err instanceof Error
            ? `Error al decodificar el audio: ${err.message}`
            : 'El formato de audio no pudo decodificarse en este navegador.',
        );
      }
    },
    [territorios, entrarEnBoveda],
  );

  const cargarPasajePreprocesado = useCallback(
    async (
      jsonFile: File,
      audioFile: File | null,
      perfilDestino: 'estudio' | 'ultrasonico' = 'estudio',
    ) => {
      setErrorMensaje(null);
      try {
        const text = await jsonFile.text();
        const parsed = JSON.parse(text) as unknown;
        const pasaje = validarPasajeJSON(parsed);

        liberarUrlsPrevias();
        let url: string | null = null;
        if (audioFile) {
          url = registrarObjectUrl(URL.createObjectURL(audioFile));
        }
        const perfilFinal: PerfilVistaBoveda =
          pasaje.modoEspectral === 'ultrasonico' ? 'ultrasonico' : perfilDestino;
        entrarEnBoveda(pasaje, url, null, perfilFinal);
      } catch (err) {
        setErrorMensaje(
          err instanceof Error
            ? err.message
            : 'No se pudo leer el archivo pasaje.json proporcionado.',
        );
      }
    },
    [entrarEnBoveda],
  );

  const abrirDemoUltrasonica = useCallback(async () => {
    setErrorMensaje(null);
    try {
      setProcesando({
        etapa: 'decodificando',
        progreso: 0.08,
        detalle: 'Sintetizando pulsos ultrasónicos a 192.000 Hz (35 kHz – 65 kHz)…',
      });
      await new Promise((r) => setTimeout(r, 20));
      const { wavBuffer, objectUrl, eventosProgramados } = generarAudioUltrasonicoDemoWav();

      let decodedBuf: AudioBuffer | null = null;
      const pasaje = await procesarPasajeAudio(wavBuffer, {
        id: TERRITORIO_ULTRASONICO_DEMO.id,
        titulo: TERRITORIO_ULTRASONICO_DEMO.titulo,
        localidad: TERRITORIO_ULTRASONICO_DEMO.localidad,
        descripcion: TERRITORIO_ULTRASONICO_DEMO.descripcion,
        especiesReferencia: TERRITORIO_ULTRASONICO_DEMO.especies,
        eventosProgramados,
        modoEspectral: 'ultrasonico',
        preservarSampleRateNativo: true,
        onProgress: (estado) => setProcesando(estado),
        onAudioDecoded: (buf) => {
          decodedBuf = buf;
        },
      });

      liberarUrlsPrevias();
      registrarObjectUrl(objectUrl);
      entrarEnBoveda(pasaje, objectUrl, decodedBuf, 'ultrasonico');
    } catch (err) {
      setProcesando(null);
      setErrorMensaje(
        err instanceof Error
          ? err.message
          : 'No se pudo generar la demostración ultrasónica.',
      );
    }
  }, [entrarEnBoveda]);

  const abrirEstacionRecorrido = useCallback(
    async (estacion: EstacionRecorrido360) => {
      setErrorMensaje(null);
      try {
        setProcesando({
          etapa: 'decodificando',
          progreso: 0.12,
          detalle: `Preparando entorno 360° y sonido territorial de ${estacion.localidad}…`,
        });
        await new Promise((r) => setTimeout(r, 20));

        const territorioMatch =
          territorios.find((t) =>
            t.localidad.toLowerCase().includes(estacion.localidad.toLowerCase()),
          ) || TERRITORIOS_SECANO[0];

        const { audioBuffer, objectUrl, eventosProgramados } =
          generarAudioTerritorioWav(territorioMatch);
        const pasaje = await procesarPasajeAudio(audioBuffer, {
          id: estacion.id,
          titulo: estacion.titulo,
          localidad: estacion.localidad,
          descripcion: estacion.descripcion,
          especiesReferencia: territorioMatch.especies,
          eventosProgramados,
          onProgress: (estado) => setProcesando(estado),
        });

        liberarUrlsPrevias();
        registrarObjectUrl(objectUrl);
        entrarEnRecorrido({
          id: estacion.id,
          titulo: estacion.titulo,
          subtitulo: estacion.subtitulo,
          localidad: estacion.localidad,
          ecosistema: estacion.ecosistema,
          coordenadasGeo: estacion.coordenadasGeo,
          descripcion: estacion.descripcion,
          panoramaUrl: null,
          panoramaTipo: 'sintetico',
          panoramaColores: estacion.panoramaColores,
          hotspots: estacion.hotspots,
          audioUrl: objectUrl,
          pasaje,
        });
      } catch (err) {
        setProcesando(null);
        setErrorMensaje(
          err instanceof Error
            ? err.message
            : 'No se pudo abrir la estación 360°.',
        );
      }
    },
    [territorios, entrarEnRecorrido],
  );

  const abrirRecorridoCloudflare = useCallback(
    async (rec: RecorridoCloudflare) => {
      setErrorMensaje(null);
      try {
        setProcesando({
          etapa: 'decodificando',
          progreso: 0.3,
          detalle: `Descargando escena 360° de ${rec.localidad} desde R2…`,
        });

        let pasaje: PasajeJSON | null = null;
        if (rec.jsonR2Key) {
          const resJson = await fetch(`/api/media/${encodeURIComponent(rec.jsonR2Key)}`);
          if (resJson.ok) {
            pasaje = validarPasajeJSON(await resJson.json());
          }
        }

        liberarUrlsPrevias();
        entrarEnRecorrido({
          id: rec.id,
          titulo: rec.titulo,
          subtitulo: rec.subtitulo,
          localidad: rec.localidad,
          ecosistema: rec.ecosistema,
          coordenadasGeo: rec.coordenadasGeo,
          descripcion: rec.descripcion,
          camaraModelo: rec.camaraModelo,
          grabadoraAudio: rec.grabadoraAudio,
          yawInicial: rec.yawInicial ?? 0,
          panoramaUrl: `/api/media/${encodeURIComponent(rec.panoramaR2Key)}`,
          panoramaTipo: rec.panoramaTipo,
          hotspots: rec.hotspots ?? [],
          audioUrl: rec.audioR2Key ? `/api/media/${encodeURIComponent(rec.audioR2Key)}` : null,
          pasaje,
        });
      } catch (err) {
        setProcesando(null);
        setErrorMensaje(
          err instanceof Error ? err.message : 'No se pudo cargar el recorrido desde R2.',
        );
      }
    },
    [entrarEnRecorrido],
  );

  const abrirRecorridoLocal = useCallback(
    async ({
      titulo,
      localidad,
      panoramaFile,
      audioFile,
      jsonFile,
      yawInicial = 0,
    }: {
      titulo: string;
      localidad: string;
      panoramaFile: File;
      audioFile: File | null;
      jsonFile: File | null;
      yawInicial?: number;
    }) => {
      setErrorMensaje(null);
      try {
        let pasaje: PasajeJSON | null = null;
        if (jsonFile) {
          const txt = await jsonFile.text();
          pasaje = validarPasajeJSON(JSON.parse(txt));
        }

        liberarUrlsPrevias();
        const panoramaUrl = registrarObjectUrl(URL.createObjectURL(panoramaFile));
        const audioUrl = audioFile ? registrarObjectUrl(URL.createObjectURL(audioFile)) : null;
        const ext = panoramaFile.name.split('.').pop()?.toLowerCase() || '';
        const esVideo =
          ext === 'mp4' ||
          ext === 'webm' ||
          ext === 'mov' ||
          panoramaFile.type.startsWith('video/');

        entrarEnRecorrido({
          id: `rec-local-${Date.now()}`,
          titulo,
          subtitulo: `Escena equirectangular 360° en ${localidad}`,
          localidad,
          ecosistema: 'Carga local en navegador',
          coordenadasGeo: 'Secano Costero',
          descripcion: `Panorama 360° local (${panoramaFile.name}).`,
          yawInicial,
          panoramaUrl,
          panoramaTipo: esVideo ? 'video' : 'imagen',
          hotspots: [],
          audioUrl,
          pasaje,
        });
      } catch (err) {
        setErrorMensaje(
          err instanceof Error ? err.message : 'No se pudo abrir el panorama 360° local.',
        );
      }
    },
    [entrarEnRecorrido],
  );

  const volverAlCatalogo = useCallback(() => {
    setTransicionando(true);
    window.setTimeout(() => {
      setPasajeActivo(null);
      setAudioUrlActivo(null);
      setAudioBufferActivo(null);
      setRecorridoActivo(null);
      setTransicionando(false);
    }, 220);
  }, []);

  const cambiarTerritorioDesdeBoveda = useCallback(
    (territorioId: string) => {
      const target = territorios.find((t) => t.id === territorioId);
      if (target) {
        void abrirTerritorio(target, perfilBoveda === 'estudio' ? 'estudio' : 'paisajes');
      }
    },
    [territorios, abrirTerritorio, perfilBoveda],
  );

  const handleAbrirAdmin = useCallback((modo: 'pasaje' | 'recorrido' = 'pasaje') => {
    setBorradorPublicacion(null);
    setAdminModoInicial(modo);
    setAdminModalAbierto(true);
  }, []);

  const handleAbrirPublicarDesdeBoveda = useCallback(
    (
      pasajeLimpio: PasajeJSON,
      bufferLimpio: AudioBuffer | null,
      meta?: {
        tipoRegistro?: TipoRegistroPasaje;
        especieNombre?: string;
        especieCientifica?: string;
        fichaEspecie?: FichaEspecie;
      },
    ) => {
      setBorradorPublicacion({
        pasaje: pasajeLimpio,
        audioBuffer: bufferLimpio,
        tipoRegistro: meta?.tipoRegistro ?? pasajeLimpio.tipoRegistro,
        especieNombre: meta?.especieNombre ?? pasajeLimpio.especiePrincipal?.nombreComun,
        especieCientifica:
          meta?.especieCientifica ?? pasajeLimpio.especiePrincipal?.nombreCientifico,
        fichaEspecie: meta?.fichaEspecie ?? pasajeLimpio.especiePrincipal,
      });
      setAdminModoInicial('pasaje');
      setAdminModalAbierto(true);
    },
    [],
  );

  return (
    <div className="relative min-h-screen">
      {/* Cortina de transición suave entre crema papel (#f7f4eb) y bosque nocturno (#1b362d) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-50 bg-[#1b362d] transition-opacity duration-300 ${
          transicionando ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {recorridoActivo ? (
        <Recorrido360Viewer
          recorrido={recorridoActivo}
          adminAutenticado={Boolean(sesionAdminVigente)}
          onVolver={volverAlCatalogo}
          onAbrirAdmin={() => handleAbrirAdmin('recorrido')}
          onAbrirBitacora={() => setBitacoraAbierta(true)}
        />
      ) : pasajeActivo ? (
        <Boveda360
          perfilVista={perfilBoveda}
          pasaje={pasajeActivo}
          audioUrl={audioUrlActivo}
          audioBuffer={audioBufferActivo}
          territorios={territorios}
          onVolverCatalogo={volverAlCatalogo}
          onCambiarTerritorio={cambiarTerritorioDesdeBoveda}
          adminAutenticado={Boolean(sesionAdminVigente)}
          onAbrirPublicarR2={handleAbrirPublicarDesdeBoveda}
          onAbrirAdmin={() => handleAbrirAdmin('pasaje')}
          onAbrirBitacora={() => setBitacoraAbierta(true)}
        />
      ) : (
        <PortadaCatalogo
          seccionActiva={seccionActiva}
          onCambiarSeccion={setSeccionActiva}
          territorios={territorios}
          recorridosD1={recorridosD1}
          fuenteCatalogo={fuenteCatalogo}
          procesando={procesando}
          errorMensaje={errorMensaje}
          onSeleccionarTerritorio={abrirTerritorio}
          onProcesarAudioLocal={procesarAudioSubido}
          onCargarPreprocesado={cargarPasajePreprocesado}
          onAbrirDemoUltrasonica={abrirDemoUltrasonica}
          onAbrirEstacionRecorrido={abrirEstacionRecorrido}
          onAbrirRecorridoCloudflare={abrirRecorridoCloudflare}
          onAbrirRecorridoLocal={abrirRecorridoLocal}
          adminAutenticado={Boolean(sesionAdminVigente)}
          onAbrirAdmin={handleAbrirAdmin}
          onAbrirBitacora={() => setBitacoraAbierta(true)}
        />
      )}

      <AdminModal
        abierto={adminModalAbierto}
        sesion={sesionAdminVigente}
        pasajesD1={pasajesD1}
        recorridosD1={recorridosD1}
        borradorInicial={borradorPublicacion}
        modoInicial={adminModoInicial}
        onCerrar={() => setAdminModalAbierto(false)}
        onAutenticado={(nuevaSesion) => setSesionAdmin(nuevaSesion)}
        onCerrarSesion={() => setSesionAdmin(null)}
        onCatalogoActualizado={refrescarCatalogo}
        onAbrirTerritorio={(t) => abrirTerritorio(t, 'paisajes')}
        onAbrirRecorrido={abrirRecorridoCloudflare}
        onAbrirBitacora={() => {
          setAdminModalAbierto(false);
          setBitacoraAbierta(true);
        }}
      />

      <BitacoraIDModal
        abierto={bitacoraAbierta}
        onCerrar={() => setBitacoraAbierta(false)}
      />
    </div>
  );
}
