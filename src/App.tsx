import { useCallback, useEffect, useRef, useState } from 'react';
import {
  codificarAudioBufferMp3,
  codificarAudioBufferWav,
} from './audio/audioExporter';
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
import {
  Recorrido360Viewer,
  type ArchivosEdicionRecorrido,
  type RecorridoVisualData,
} from './components/Recorrido360Viewer';
import {
  FILTRO_GEOGRAFICO_DEFECTO,
  normalizarFiltroGeografico,
} from './data/avifaunaRegiones';
import type { EstacionRecorrido360 } from './data/recorridosData';
import { TERRITORIOS_SECANO } from './data/territorios';
import {
  eliminarEdicionPaisajeLocal,
  eliminarEdicionRecorridoLocal,
  guardarEdicionPaisajeLocal,
  guardarEdicionRecorridoLocal,
  obtenerEdicionPaisajeLocal,
  obtenerEdicionRecorridoLocal,
} from './services/localEditsStore';
import {
  actualizarPasajeCloudflare,
  actualizarRecorridoCloudflare,
  cargarCatalogoTerritorial,
  cargarRecorridosCloudflare,
  type SesionAdmin,
} from './services/pasajesApi';
import type {
  FichaEspecie,
  FiltroGeografico,
  ModoEspectral,
  PasajeJSON,
  ProgresoProcesamiento,
  RecorridoCloudflare,
  SeccionApp,
  TerritorioSecano,
  TipoRegistroPasaje,
} from './types/bioacustica';

const MAX_WORKER_BODY_BYTES = 23 * 1024 * 1024;

export default function App() {
  const [seccionActiva, setSeccionActiva] = useState<SeccionApp>('paisajes');

  const [territorios, setTerritorios] = useState<TerritorioSecano[]>(TERRITORIOS_SECANO);
  const [pasajesD1, setPasajesD1] = useState<TerritorioSecano[]>([]);
  const [recorridosD1, setRecorridosD1] = useState<RecorridoCloudflare[]>([]);
  const [fuenteCatalogo, setFuenteCatalogo] = useState<'d1' | 'local'>('local');
  const [, setVersionLocal] = useState(0);

  const [pasajeActivo, setPasajeActivo] = useState<PasajeJSON | null>(null);
  const [perfilBoveda, setPerfilBoveda] = useState<PerfilVistaBoveda>('paisajes');
  const [abrirEditorBoveda, setAbrirEditorBoveda] = useState(false);
  const [audioUrlActivo, setAudioUrlActivo] = useState<string | null>(null);
  const [audioBufferActivo, setAudioBufferActivo] = useState<AudioBuffer | null>(null);

  const [recorridoActivo, setRecorridoActivo] = useState<RecorridoVisualData | null>(null);
  const [abrirEditorRecorrido, setAbrirEditorRecorrido] = useState(false);

  const [transicionando, setTransicionando] = useState(false);
  const [procesando, setProcesando] = useState<ProgresoProcesamiento | null>(null);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);
  const [filtroGeografico, setFiltroGeografico] = useState<FiltroGeografico>(
    FILTRO_GEOGRAFICO_DEFECTO,
  );

  const [sesionAdmin, setSesionAdmin] = useState<SesionAdmin | null>(null);
  const [adminModalAbierto, setAdminModalAbierto] = useState(false);
  const [bitacoraAbierta, setBitacoraAbierta] = useState(false);
  const [adminModoInicial, setAdminModoInicial] = useState<'pasaje' | 'recorrido'>('pasaje');
  const [borradorPublicacion, setBorradorPublicacion] =
    useState<BorradorPublicacionBoveda | null>(null);
  const [edicionAdminPasaje, setEdicionAdminPasaje] = useState<TerritorioSecano | null>(null);
  const [edicionAdminRecorrido, setEdicionAdminRecorrido] =
    useState<RecorridoCloudflare | null>(null);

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
        setEdicionAdminPasaje(null);
        setEdicionAdminRecorrido(null);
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
      abrirEditor = false,
    ) => {
      setTransicionando(true);
      window.setTimeout(() => {
        setRecorridoActivo(null);
        setAbrirEditorRecorrido(false);
        setPerfilBoveda(perfil);
        setAbrirEditorBoveda(Boolean(sesionAdminVigente) && abrirEditor);
        setPasajeActivo(pasaje);
        setAudioUrlActivo(urlAudio);
        setAudioBufferActivo(bufferAudio);
        setProcesando(null);
        setTransicionando(false);
      }, 240);
    },
    [sesionAdminVigente],
  );

  const entrarEnRecorrido = useCallback(
    (recorrido: RecorridoVisualData, abrirEditor = false) => {
      setTransicionando(true);
      window.setTimeout(() => {
        setPasajeActivo(null);
        setAbrirEditorBoveda(false);
        setAudioUrlActivo(null);
        setAudioBufferActivo(null);
        setAbrirEditorRecorrido(Boolean(sesionAdminVigente) && abrirEditor);
        setRecorridoActivo(recorrido);
        setProcesando(null);
        setTransicionando(false);
      }, 240);
    },
    [sesionAdminVigente],
  );

  const abrirTerritorio = useCallback(
    async (
      territorio: TerritorioSecano,
      perfil: 'paisajes' | 'estudio' = 'paisajes',
      abrirEditor = false,
    ) => {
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
            validado.titulo = territorio.titulo || validado.titulo;
            validado.localidad = territorio.localidad || validado.localidad;
            validado.descripcion = territorio.descripcion || validado.descripcion;
            if (territorio.tipoRegistro === 'especie') {
              validado.tipoRegistro = 'especie';
              validado.especiePrincipal = territorio.fichaEspecie ?? validado.especiePrincipal;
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
            entrarEnBoveda(validado, audioEndpoint, decodedBuffer, perfilFinal, abrirEditor);
            return;
          }
        }

        const edLocal = obtenerEdicionPaisajeLocal(territorio.id);

        setProcesando({
          etapa: 'decodificando',
          progreso: 0.05,
          detalle: `Generando paisaje acústico de ${territorio.localidad}…`,
        });

        await new Promise((r) => setTimeout(r, 20));
        const { audioBuffer, objectUrl, eventosProgramados } = generarAudioTerritorioWav(territorio);

        let pasaje: PasajeJSON;
        if (edLocal?.pasaje) {
          pasaje = {
            ...edLocal.pasaje,
            titulo: territorio.titulo,
            localidad: territorio.localidad,
            descripcion: territorio.descripcion,
          };
        } else {
          pasaje = await procesarPasajeAudio(audioBuffer, {
            id: territorio.id,
            titulo: territorio.titulo,
            localidad: territorio.localidad,
            descripcion: territorio.descripcion,
            especiesReferencia: territorio.especies,
            eventosProgramados,
            modoEspectral: territorio.modoEspectral,
            onProgress: (estado) => setProcesando(estado),
          });
          if (edLocal?.territorio) {
            pasaje = {
              ...pasaje,
              titulo: edLocal.territorio.titulo,
              localidad: edLocal.territorio.localidad,
              descripcion: edLocal.territorio.descripcion,
              modoEspectral: edLocal.territorio.modoEspectral ?? pasaje.modoEspectral,
              especiePrincipal: edLocal.territorio.fichaEspecie ?? pasaje.especiePrincipal,
            };
          }
        }

        liberarUrlsPrevias();
        registrarObjectUrl(objectUrl);
        const perfilFinal: PerfilVistaBoveda =
          pasaje.modoEspectral === 'ultrasonico' || territorio.modoEspectral === 'ultrasonico'
            ? 'ultrasonico'
            : perfil;
        entrarEnBoveda(pasaje, objectUrl, audioBuffer, perfilFinal, abrirEditor);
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
      filtroGeografico: filtroParam,
    }: {
      audioFile: File;
      titulo: string;
      localidad: string;
      descripcion: string;
      onnxFile: File | null;
      modoEspectral?: ModoEspectral;
      perfilDestino?: 'estudio' | 'ultrasonico';
      filtroGeografico?: FiltroGeografico;
    }) => {
      setErrorMensaje(null);
      try {
        const filtroActivo = normalizarFiltroGeografico(filtroParam ?? filtroGeografico);
        setFiltroGeografico(filtroActivo);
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
          filtroGeografico: filtroActivo,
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
        entrarEnBoveda(pasaje, url, decodedAudioBuffer, perfilDestino, false);
      } catch (err) {
        setProcesando(null);
        setErrorMensaje(
          err instanceof Error
            ? `Error al decodificar el audio: ${err.message}`
            : 'El formato de audio no pudo decodificarse en este navegador.',
        );
      }
    },
    [territorios, entrarEnBoveda, filtroGeografico],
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
        entrarEnBoveda(pasaje, url, null, perfilFinal, false);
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
      entrarEnBoveda(pasaje, objectUrl, decodedBuf, 'ultrasonico', false);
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
    async (estacion: EstacionRecorrido360, abrirEditor = false) => {
      setErrorMensaje(null);
      try {
        const edLocal = obtenerEdicionRecorridoLocal(estacion.id);
        const localidadFinal = edLocal?.localidad || estacion.localidad;

        setProcesando({
          etapa: 'decodificando',
          progreso: 0.12,
          detalle: `Preparando entorno 360° y sonido territorial de ${localidadFinal}…`,
        });
        await new Promise((r) => setTimeout(r, 20));

        const territorioMatch =
          territorios.find((t) =>
            t.localidad.toLowerCase().includes(localidadFinal.toLowerCase()),
          ) || TERRITORIOS_SECANO[0];

        const { audioBuffer, objectUrl, eventosProgramados } =
          generarAudioTerritorioWav(territorioMatch);
        const pasaje = edLocal?.pasaje
          ? edLocal.pasaje
          : await procesarPasajeAudio(audioBuffer, {
              id: estacion.id,
              titulo: edLocal?.titulo || estacion.titulo,
              localidad: localidadFinal,
              descripcion: edLocal?.descripcion ?? estacion.descripcion,
              especiesReferencia: territorioMatch.especies,
              eventosProgramados,
              onProgress: (estado) => setProcesando(estado),
            });

        liberarUrlsPrevias();
        registrarObjectUrl(objectUrl);
        entrarEnRecorrido(
          {
            id: estacion.id,
            titulo: edLocal?.titulo || estacion.titulo,
            subtitulo: edLocal?.subtitulo ?? estacion.subtitulo,
            localidad: localidadFinal,
            ecosistema: edLocal?.ecosistema || estacion.ecosistema,
            coordenadasGeo: edLocal?.coordenadasGeo || estacion.coordenadasGeo,
            descripcion: edLocal?.descripcion ?? estacion.descripcion,
            camaraModelo: edLocal?.camaraModelo ?? estacion.camaraModelo,
            grabadoraAudio: edLocal?.grabadoraAudio ?? estacion.grabadoraAudio,
            yawInicial: edLocal?.yawInicial ?? estacion.yawInicial ?? 0,
            panoramaUrl: null,
            panoramaTipo: 'sintetico',
            panoramaColores: estacion.panoramaColores,
            hotspots: edLocal?.hotspots ?? estacion.hotspots,
            audioUrl: objectUrl,
            pasaje,
          },
          abrirEditor,
        );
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
    async (rec: RecorridoCloudflare, abrirEditor = false) => {
      setErrorMensaje(null);
      try {
        const edLocal = obtenerEdicionRecorridoLocal(rec.id);
        setProcesando({
          etapa: 'decodificando',
          progreso: 0.3,
          detalle: `Descargando escena 360° de ${edLocal?.localidad || rec.localidad} desde R2…`,
        });

        let pasaje: PasajeJSON | null = edLocal?.pasaje ?? null;
        if (!pasaje && rec.jsonR2Key) {
          const resJson = await fetch(`/api/media/${encodeURIComponent(rec.jsonR2Key)}`);
          if (resJson.ok) {
            pasaje = validarPasajeJSON(await resJson.json());
          }
        }

        liberarUrlsPrevias();
        entrarEnRecorrido(
          {
            id: rec.id,
            titulo: edLocal?.titulo || rec.titulo,
            subtitulo: edLocal?.subtitulo ?? rec.subtitulo,
            localidad: edLocal?.localidad || rec.localidad,
            ecosistema: edLocal?.ecosistema || rec.ecosistema,
            coordenadasGeo: edLocal?.coordenadasGeo || rec.coordenadasGeo,
            descripcion: edLocal?.descripcion ?? rec.descripcion,
            camaraModelo: edLocal?.camaraModelo ?? rec.camaraModelo,
            grabadoraAudio: edLocal?.grabadoraAudio ?? rec.grabadoraAudio,
            yawInicial: edLocal?.yawInicial ?? rec.yawInicial ?? 0,
            panoramaUrl: `/api/media/${encodeURIComponent(rec.panoramaR2Key)}`,
            panoramaTipo: rec.panoramaTipo,
            hotspots: edLocal?.hotspots ?? rec.hotspots ?? [],
            audioUrl: rec.audioR2Key ? `/api/media/${encodeURIComponent(rec.audioR2Key)}` : null,
            pasaje,
          },
          abrirEditor,
        );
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

        entrarEnRecorrido(
          {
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
          },
          false,
        );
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
      setAbrirEditorBoveda(false);
      setAudioUrlActivo(null);
      setAudioBufferActivo(null);
      setRecorridoActivo(null);
      setAbrirEditorRecorrido(false);
      setTransicionando(false);
    }, 220);
  }, []);

  const cambiarTerritorioDesdeBoveda = useCallback(
    (territorioId: string) => {
      const target = territorios.find((t) => t.id === territorioId);
      if (target) {
        void abrirTerritorio(
          target,
          perfilBoveda === 'estudio' ? 'estudio' : 'paisajes',
          false,
        );
      }
    },
    [territorios, abrirTerritorio, perfilBoveda],
  );

  const handleAbrirAdmin = useCallback((modo: 'pasaje' | 'recorrido' = 'pasaje') => {
    setBorradorPublicacion(null);
    setEdicionAdminPasaje(null);
    setEdicionAdminRecorrido(null);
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
      setEdicionAdminPasaje(null);
      setEdicionAdminRecorrido(null);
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

  const handleGuardarEdicionPasaje = useCallback(
    async (pasajeActualizado: PasajeJSON, bufferLimpio: AudioBuffer | null) => {
      if (!sesionAdminVigente) {
        throw new Error('Acceso restringido: inicia sesión como administrador para editar paisajes.');
      }
      const esD1 = pasajesD1.some((p) => p.id === pasajeActualizado.id);

      if (esD1 && sesionAdminVigente && sesionAdminVigente.token !== 'local-preview') {
        const audioModificado = Boolean(
          bufferLimpio &&
            ((pasajeActualizado.matematica3D?.puntosSilenciados ?? 0) > 0 ||
              (pasajeActualizado.matematica3D?.aislamientoPct ?? 0) > 0 ||
              (pasajeActivo && Math.abs(pasajeActualizado.duracionSeg - pasajeActivo.duracionSeg) > 0.15)),
        );

        let audioBlob: Blob | null = null;
        let audioExt: 'wav' | 'mp3' = 'wav';
        if (audioModificado && bufferLimpio) {
          const wav = codificarAudioBufferWav(bufferLimpio);
          if (wav.size <= MAX_WORKER_BODY_BYTES) {
            audioBlob = wav;
            audioExt = 'wav';
          } else {
            audioBlob = await codificarAudioBufferMp3(bufferLimpio);
            audioExt = 'mp3';
          }
        }

        const ficha = pasajeActualizado.especiePrincipal;
        await actualizarPasajeCloudflare({
          token: sesionAdminVigente.token,
          id: pasajeActualizado.id,
          titulo: pasajeActualizado.titulo,
          localidad: pasajeActualizado.localidad,
          descripcion: pasajeActualizado.descripcion,
          pasaje: pasajeActualizado,
          audioBlob,
          audioExtension: audioExt,
          tipoRegistro: pasajeActualizado.tipoRegistro === 'especie' ? 'especie' : 'pasaje',
          especieNombre: ficha?.nombreComun || '',
          especieCientifica: ficha?.nombreCientifico || '',
          fichaEspecie: ficha,
        });

        setPasajeActivo(pasajeActualizado);
        if (bufferLimpio) setAudioBufferActivo(bufferLimpio);
        await refrescarCatalogo();
        return 'Cambios guardados en Cloudflare R2 y D1.';
      }

      const existente = territorios.find((t) => t.id === pasajeActualizado.id);
      const ficha = pasajeActualizado.especiePrincipal ?? existente?.fichaEspecie;
      const actualizado: TerritorioSecano = existente
        ? {
            ...existente,
            titulo: pasajeActualizado.titulo,
            localidad: pasajeActualizado.localidad,
            descripcion: pasajeActualizado.descripcion,
            duracionDemoSeg: Number(pasajeActualizado.duracionSeg.toFixed(1)),
            modoEspectral: pasajeActualizado.modoEspectral ?? existente.modoEspectral,
            sampleRate: pasajeActualizado.sampleRate ?? existente.sampleRate,
            fichaEspecie: ficha,
            especieNombre: ficha?.nombreComun ?? existente.especieNombre,
            especieCientifica: ficha?.nombreCientifico ?? existente.especieCientifica,
          }
        : {
            id: pasajeActualizado.id,
            localidad: pasajeActualizado.localidad,
            titulo: pasajeActualizado.titulo,
            ecosistema:
              pasajeActualizado.tipoRegistro === 'especie'
                ? ficha?.habitat || `Registro individual · ${pasajeActualizado.localidad}`
                : 'Edición local en navegador',
            coordenadasGeo: 'Secano Costero · Chile',
            descripcion: pasajeActualizado.descripcion,
            duracionDemoSeg: Number(pasajeActualizado.duracionSeg.toFixed(1)),
            perfilAcustico: { oleaje: 0.35, viento: 0.35, bosque: 0.5, aves: 0.85 },
            especies: ficha
              ? [
                  {
                    nombreComun: ficha.nombreComun,
                    nombreCientifico: ficha.nombreCientifico,
                    frecuenciaBaseHz: ficha.rangoHz[0],
                    patron: ficha.patron ?? 'canto',
                  },
                ]
              : [],
            modoEspectral: pasajeActualizado.modoEspectral ?? 'audible',
            tipoContenido:
              pasajeActualizado.modoEspectral === 'ultrasonico' ? 'ultrasonico' : 'paisaje',
            sampleRate: pasajeActualizado.sampleRate,
            tipoRegistro: pasajeActualizado.tipoRegistro,
            especieNombre: ficha?.nombreComun,
            especieCientifica: ficha?.nombreCientifico,
            fichaEspecie: ficha,
          };

      guardarEdicionPaisajeLocal(actualizado, pasajeActualizado);
      setPasajeActivo(pasajeActualizado);
      if (bufferLimpio) setAudioBufferActivo(bufferLimpio);
      await refrescarCatalogo();
      setVersionLocal((v) => v + 1);
      return esD1
        ? 'Cambios guardados localmente (inicia sesión en el Visor Admin conectado a Cloudflare para sincronizar en D1/R2).'
        : 'Cambios guardados localmente en este navegador.';
    },
    [pasajesD1, pasajeActivo, territorios, sesionAdminVigente, refrescarCatalogo],
  );

  const handleGuardarEdicionRecorrido = useCallback(
    async (recorridoActualizado: RecorridoVisualData, archivos?: ArchivosEdicionRecorrido) => {
      if (!sesionAdminVigente) {
        throw new Error(
          'Acceso restringido: inicia sesión como administrador para editar recorridos 360°.',
        );
      }
      const esD1 = recorridosD1.some((r) => r.id === recorridoActualizado.id);

      if (esD1 && sesionAdminVigente && sesionAdminVigente.token !== 'local-preview') {
        await actualizarRecorridoCloudflare({
          token: sesionAdminVigente.token,
          id: recorridoActualizado.id,
          titulo: recorridoActualizado.titulo,
          localidad: recorridoActualizado.localidad,
          subtitulo: recorridoActualizado.subtitulo,
          ecosistema: recorridoActualizado.ecosistema,
          coordenadasGeo: recorridoActualizado.coordenadasGeo,
          descripcion: recorridoActualizado.descripcion,
          camaraModelo: recorridoActualizado.camaraModelo || '',
          grabadoraAudio: recorridoActualizado.grabadoraAudio || '',
          yawInicial: recorridoActualizado.yawInicial ?? 0,
          hotspotsJson: JSON.stringify(recorridoActualizado.hotspots),
          panoramaFile: archivos?.panoramaFile ?? null,
          audioFile: archivos?.audioFile ?? null,
          pasajeJson: recorridoActualizado.pasaje,
        });

        setRecorridoActivo(recorridoActualizado);
        await refrescarCatalogo();
        return 'Recorrido 360° actualizado en Cloudflare R2 y D1.';
      }

      guardarEdicionRecorridoLocal({
        id: recorridoActualizado.id,
        titulo: recorridoActualizado.titulo,
        subtitulo: recorridoActualizado.subtitulo,
        localidad: recorridoActualizado.localidad,
        ecosistema: recorridoActualizado.ecosistema,
        coordenadasGeo: recorridoActualizado.coordenadasGeo,
        descripcion: recorridoActualizado.descripcion,
        camaraModelo: recorridoActualizado.camaraModelo,
        grabadoraAudio: recorridoActualizado.grabadoraAudio,
        yawInicial: recorridoActualizado.yawInicial ?? 0,
        hotspots: recorridoActualizado.hotspots,
        pasaje: recorridoActualizado.pasaje,
      });

      setRecorridoActivo(recorridoActualizado);
      await refrescarCatalogo();
      setVersionLocal((v) => v + 1);

      if (archivos?.panoramaFile || archivos?.audioFile) {
        return 'Metadatos y hotspots guardados localmente (en vista previa los nuevos archivos de panorama o audio aplican durante esta sesión; en Cloudflare R2 se guardan de forma permanente).';
      }
      return 'Cambios del recorrido 360° guardados localmente en este navegador.';
    },
    [recorridosD1, sesionAdminVigente, refrescarCatalogo],
  );

  const handleRestablecerEdicionLocal = useCallback(
    async (tipo: 'paisaje' | 'recorrido', id: string) => {
      if (!sesionAdminVigente) return;
      if (tipo === 'paisaje') {
        eliminarEdicionPaisajeLocal(id);
      } else {
        eliminarEdicionRecorridoLocal(id);
      }
      await refrescarCatalogo();
      setVersionLocal((v) => v + 1);
    },
    [sesionAdminVigente, refrescarCatalogo],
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
          abrirEditorInicial={Boolean(sesionAdminVigente) && abrirEditorRecorrido}
          onGuardarEdicionRecorrido={
            sesionAdminVigente ? handleGuardarEdicionRecorrido : undefined
          }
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
          filtroGeograficoInicial={pasajeActivo.filtroGeografico ?? filtroGeografico}
          onCambiarFiltroGeografico={setFiltroGeografico}
          abrirEditorInicial={Boolean(sesionAdminVigente) && abrirEditorBoveda}
          onVolverCatalogo={volverAlCatalogo}
          onCambiarTerritorio={cambiarTerritorioDesdeBoveda}
          adminAutenticado={Boolean(sesionAdminVigente)}
          onGuardarEdicionPasaje={
            sesionAdminVigente ? handleGuardarEdicionPasaje : undefined
          }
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
          filtroGeografico={filtroGeografico}
          onCambiarFiltroGeografico={setFiltroGeografico}
          onSeleccionarTerritorio={(t, perfil) => void abrirTerritorio(t, perfil, false)}
          onEditarTerritorio={
            sesionAdminVigente ? (t) => void abrirTerritorio(t, 'estudio', true) : undefined
          }
          onProcesarAudioLocal={procesarAudioSubido}
          onCargarPreprocesado={cargarPasajePreprocesado}
          onAbrirDemoUltrasonica={abrirDemoUltrasonica}
          onAbrirEstacionRecorrido={(est) => void abrirEstacionRecorrido(est, false)}
          onEditarEstacionRecorrido={
            sesionAdminVigente ? (est) => void abrirEstacionRecorrido(est, true) : undefined
          }
          onAbrirRecorridoCloudflare={(rec) => void abrirRecorridoCloudflare(rec, false)}
          onEditarRecorridoCloudflare={
            sesionAdminVigente ? (rec) => void abrirRecorridoCloudflare(rec, true) : undefined
          }
          onRestablecerEdicionLocal={
            sesionAdminVigente
              ? (tipo, id) => void handleRestablecerEdicionLocal(tipo, id)
              : undefined
          }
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
        edicionPasajeInicial={edicionAdminPasaje}
        edicionRecorridoInicial={edicionAdminRecorrido}
        modoInicial={adminModoInicial}
        onCerrar={() => {
          setAdminModalAbierto(false);
          setEdicionAdminPasaje(null);
          setEdicionAdminRecorrido(null);
        }}
        onAutenticado={(nuevaSesion) => setSesionAdmin(nuevaSesion)}
        onCerrarSesion={() => {
          setSesionAdmin(null);
          setAbrirEditorBoveda(false);
          setAbrirEditorRecorrido(false);
        }}
        onCatalogoActualizado={refrescarCatalogo}
        onAbrirTerritorio={(t) => void abrirTerritorio(t, 'paisajes', false)}
        onAbrirRecorrido={(rec) => void abrirRecorridoCloudflare(rec, false)}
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
