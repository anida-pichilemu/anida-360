import { useCallback, useEffect, useRef, useState } from 'react';
import { generarAudioTerritorioWav } from './audio/demoSynth';
import { procesarPasajeAudio, validarPasajeJSON } from './audio/pipeline';
import { Boveda360 } from './components/Boveda360';
import { PortadaCatalogo } from './components/PortadaCatalogo';
import { TERRITORIOS_SECANO } from './data/territorios';
import { cargarCatalogoTerritorial } from './services/pasajesApi';
import type { PasajeJSON, ProgresoProcesamiento, TerritorioSecano } from './types/bioacustica';

export default function App() {
  const [territorios, setTerritorios] = useState<TerritorioSecano[]>(TERRITORIOS_SECANO);
  const [fuenteCatalogo, setFuenteCatalogo] = useState<'d1' | 'local'>('local');

  const [pasajeActivo, setPasajeActivo] = useState<PasajeJSON | null>(null);
  const [audioUrlActivo, setAudioUrlActivo] = useState<string | null>(null);
  const [audioBufferActivo, setAudioBufferActivo] = useState<AudioBuffer | null>(null);
  const [transicionando, setTransicionando] = useState(false);

  const [procesando, setProcesando] = useState<ProgresoProcesamiento | null>(null);
  const [errorMensaje, setErrorMensaje] = useState<string | null>(null);

  const objectUrlRef = useRef<string | null>(null);

  const liberarUrlPrevia = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  useEffect(() => {
    cargarCatalogoTerritorial().then((res) => {
      setTerritorios(res.territorios);
      setFuenteCatalogo(res.fuente);
    });
    return () => {
      liberarUrlPrevia();
    };
  }, []);

  const entrarEnBoveda = useCallback(
    (pasaje: PasajeJSON, urlAudio: string | null, bufferAudio: AudioBuffer | null = null) => {
      setTransicionando(true);
      window.setTimeout(() => {
        setPasajeActivo(pasaje);
        setAudioUrlActivo(urlAudio);
        setAudioBufferActivo(bufferAudio);
        setProcesando(null);
        setTransicionando(false);
      }, 260);
    },
    [],
  );

  const abrirTerritorio = useCallback(
    async (territorio: TerritorioSecano) => {
      setErrorMensaje(null);
      try {
        // Si el territorio proviene de Cloudflare D1 y tiene claves R2, intentar cargar JSON + audio desde /api/media/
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
            liberarUrlPrevia();
            entrarEnBoveda(validado, `/api/media/${encodeURIComponent(territorio.audioR2Key)}`);
            return;
          }
        }

        // Modo local / síntesis territorial en tiempo real + pipeline bioacústico real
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

        liberarUrlPrevia();
        objectUrlRef.current = objectUrl;
        entrarEnBoveda(pasaje, objectUrl, audioBuffer);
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
    }: {
      audioFile: File;
      titulo: string;
      localidad: string;
      descripcion: string;
      onnxFile: File | null;
    }) => {
      setErrorMensaje(null);
      try {
        setProcesando({
          etapa: 'decodificando',
          progreso: 0.04,
          detalle: `Leyendo archivo ${audioFile.name}…`,
        });

        const [audioBuffer, modelBuffer] = await Promise.all([
          audioFile.arrayBuffer(),
          onnxFile ? onnxFile.arrayBuffer() : Promise.resolve(null),
        ]);

        const territorioRef = territorios.find(
          (t) => t.localidad.toLowerCase() === localidad.toLowerCase(),
        );

        let decodedAudioBuffer: AudioBuffer | null = null;
        const pasaje = await procesarPasajeAudio(audioBuffer, {
          id: `local-${Date.now()}`,
          titulo,
          localidad,
          descripcion,
          especiesReferencia: territorioRef?.especies ?? TERRITORIOS_SECANO[0].especies,
          customModelBuffer: modelBuffer,
          onProgress: (estado) => setProcesando(estado),
          onAudioDecoded: (buf) => {
            decodedAudioBuffer = buf;
          },
        });

        liberarUrlPrevia();
        const url = URL.createObjectURL(audioFile);
        objectUrlRef.current = url;
        entrarEnBoveda(pasaje, url, decodedAudioBuffer);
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
    async (jsonFile: File, audioFile: File | null) => {
      setErrorMensaje(null);
      try {
        const text = await jsonFile.text();
        const parsed = JSON.parse(text) as unknown;
        const pasaje = validarPasajeJSON(parsed);

        liberarUrlPrevia();
        let url: string | null = null;
        if (audioFile) {
          url = URL.createObjectURL(audioFile);
          objectUrlRef.current = url;
        }
        entrarEnBoveda(pasaje, url);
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

  const volverAlCatalogo = useCallback(() => {
    setTransicionando(true);
    window.setTimeout(() => {
      setPasajeActivo(null);
      setAudioUrlActivo(null);
      setAudioBufferActivo(null);
      setTransicionando(false);
    }, 220);
  }, []);

  const cambiarTerritorioDesdeBoveda = useCallback(
    (territorioId: string) => {
      const target = territorios.find((t) => t.id === territorioId);
      if (target) {
        abrirTerritorio(target);
      }
    },
    [territorios, abrirTerritorio],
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

      {pasajeActivo ? (
        <Boveda360
          pasaje={pasajeActivo}
          audioUrl={audioUrlActivo}
          audioBuffer={audioBufferActivo}
          territorios={territorios}
          onVolverCatalogo={volverAlCatalogo}
          onCambiarTerritorio={cambiarTerritorioDesdeBoveda}
        />
      ) : (
        <PortadaCatalogo
          territorios={territorios}
          fuenteCatalogo={fuenteCatalogo}
          procesando={procesando}
          errorMensaje={errorMensaje}
          onSeleccionarTerritorio={abrirTerritorio}
          onProcesarAudioLocal={procesarAudioSubido}
          onCargarPreprocesado={cargarPasajePreprocesado}
        />
      )}
    </div>
  );
}
