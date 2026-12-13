import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CloudUpload,
  Compass,
  Database,
  FileAudio,
  FileJson,
  Image as ImageIcon,
  Lock,
  LogOut,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  codificarAudioBufferMp3,
  codificarAudioBufferWav,
} from '../audio/audioExporter';
import { procesarPasajeAudio, validarPasajeJSON } from '../audio/pipeline';
import { TERRITORIOS_SECANO } from '../data/territorios';
import {
  actualizarPasajeCloudflare,
  actualizarRecorridoCloudflare,
  configurarClaveAdmin,
  eliminarPasajeCloudflare,
  eliminarRecorridoCloudflare,
  iniciarSesionAdmin,
  obtenerEstadoAdmin,
  publicarPasajeCloudflare,
  publicarRecorridoCloudflare,
  type EstadoAdminCloudflare,
  type SesionAdmin,
} from '../services/pasajesApi';
import type {
  FichaEspecie,
  ModoEspectral,
  PasajeJSON,
  RecorridoCloudflare,
  TerritorioSecano,
  TipoRegistroPasaje,
} from '../types/bioacustica';
import { LogoAnida } from './LogoAnida';

export interface BorradorPublicacionBoveda {
  pasaje: PasajeJSON;
  audioBuffer: AudioBuffer | null;
  tipoRegistro?: TipoRegistroPasaje;
  especieNombre?: string;
  especieCientifica?: string;
  fichaEspecie?: FichaEspecie;
}

interface AdminModalProps {
  abierto: boolean;
  sesion: SesionAdmin | null;
  pasajesD1: TerritorioSecano[];
  recorridosD1: RecorridoCloudflare[];
  borradorInicial: BorradorPublicacionBoveda | null;
  edicionPasajeInicial?: TerritorioSecano | null;
  edicionRecorridoInicial?: RecorridoCloudflare | null;
  modoInicial?: 'pasaje' | 'recorrido';
  onCerrar: () => void;
  onAutenticado: (sesion: SesionAdmin) => void;
  onCerrarSesion: () => void;
  onCatalogoActualizado: () => Promise<void>;
  onAbrirTerritorio: (territorio: TerritorioSecano) => void;
  onAbrirRecorrido: (recorrido: RecorridoCloudflare) => void;
  onAbrirBitacora?: () => void;
}

const MAX_WORKER_BODY_BYTES = 23 * 1024 * 1024;
const LOCAL_ADMIN_STORAGE_KEY = 'anida360_local_admin_cred_v1';

interface LocalAdminCred {
  saltHex: string;
  hashHex: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function deriveLocalPbkdf2Hex(passcode: string, saltBytes: Uint8Array): Promise<string> {
  const enc = new TextEncoder();
  const keyMat = await crypto.subtle.importKey(
    'raw',
    enc.encode(passcode),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const saltBuf = new Uint8Array(saltBytes).buffer;
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBuf, iterations: 100000, hash: 'SHA-256' },
    keyMat,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

function leerCredencialLocal(): LocalAdminCred | null {
  try {
    const raw = localStorage.getItem(LOCAL_ADMIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalAdminCred>;
    if (
      typeof parsed.saltHex === 'string' &&
      typeof parsed.hashHex === 'string' &&
      parsed.saltHex.length >= 16 &&
      parsed.hashHex.length === 64
    ) {
      return { saltHex: parsed.saltHex, hashHex: parsed.hashHex };
    }
  } catch {
    // Ignorar errores de almacenamiento
  }
  return null;
}

async function prepararAudioParaR2(
  audioBuffer: AudioBuffer | null,
  archivoOriginal: File | null,
): Promise<{ blob: Blob; ext: 'wav' | 'mp3' | 'ogg' | 'webm' }> {
  if (archivoOriginal && archivoOriginal.size <= MAX_WORKER_BODY_BYTES) {
    const rawExt = archivoOriginal.name.split('.').pop()?.toLowerCase();
    const ext: 'wav' | 'mp3' | 'ogg' | 'webm' =
      rawExt === 'mp3' || rawExt === 'ogg' || rawExt === 'webm' ? rawExt : 'wav';
    return { blob: archivoOriginal, ext };
  }

  if (!audioBuffer) {
    throw new Error('Se requiere un archivo de audio o un pasaje decodificado para subir a R2.');
  }

  const wavBlob = codificarAudioBufferWav(audioBuffer);
  if (wavBlob.size <= MAX_WORKER_BODY_BYTES) {
    return { blob: wavBlob, ext: 'wav' };
  }

  const mp3Blob = await codificarAudioBufferMp3(audioBuffer);
  return { blob: mp3Blob, ext: 'mp3' };
}

export const AdminModal: React.FC<AdminModalProps> = ({
  abierto,
  sesion,
  pasajesD1,
  recorridosD1,
  borradorInicial,
  edicionPasajeInicial = null,
  edicionRecorridoInicial = null,
  modoInicial = 'pasaje',
  onCerrar,
  onAutenticado,
  onCerrarSesion,
  onCatalogoActualizado,
  onAbrirTerritorio,
  onAbrirRecorrido,
  onAbrirBitacora,
}) => {
  const [estado, setEstado] = useState<EstadoAdminCloudflare | null>(null);
  const [cargandoEstado, setCargandoEstado] = useState(false);

  const [passcode, setPasscode] = useState('');
  const [passcodeConfirm, setPasscodeConfirm] = useState('');
  const [authCargando, setAuthCargando] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tieneClaveLocal, setTieneClaveLocal] = useState<boolean>(() => Boolean(leerCredencialLocal()));

  const [tab, setTab] = useState<'publicar' | 'publicar-recorrido' | 'catalogo'>('publicar');

  // Campos pasaje sonoro
  const [titulo, setTitulo] = useState('');
  const [localidad, setLocalidad] = useState(TERRITORIOS_SECANO[0].localidad);
  const [descripcion, setDescripcion] = useState('');
  const [archivoAudio, setArchivoAudio] = useState<File | null>(null);
  const [usarBorradorBoveda, setUsarBorradorBoveda] = useState(false);
  const [modoEspectralPub, setModoEspectralPub] = useState<ModoEspectral>('audible');

  // Campos recorrido 360°
  const [recTitulo, setRecTitulo] = useState('');
  const [recLocalidad, setRecLocalidad] = useState(TERRITORIOS_SECANO[0].localidad);
  const [recSubtitulo, setRecSubtitulo] = useState('');
  const [recEcosistema, setRecEcosistema] = useState('Litoral y quebradas costeras');
  const [recCoordenadas, setRecCoordenadas] = useState('34°23′S 72°00′W');
  const [recDescripcion, setRecDescripcion] = useState('');
  const [recCamaraModelo, setRecCamaraModelo] = useState('');
  const [recGrabadoraAudio, setRecGrabadoraAudio] = useState('');
  const [recYawInicial, setRecYawInicial] = useState(0);
  const [recHotspotsJson, setRecHotspotsJson] = useState('');
  const [recPanoramaFile, setRecPanoramaFile] = useState<File | null>(null);
  const [recAudioFile, setRecAudioFile] = useState<File | null>(null);
  const [recJsonFile, setRecJsonFile] = useState<File | null>(null);

  const [editandoPasaje, setEditandoPasaje] = useState<TerritorioSecano | null>(null);
  const [editandoRecorrido, setEditandoRecorrido] = useState<RecorridoCloudflare | null>(null);

  const [publicando, setPublicando] = useState(false);
  const [progresoTexto, setProgresoTexto] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const recPanoramaInputRef = useRef<HTMLInputElement>(null);
  const recAudioInputRef = useRef<HTMLInputElement>(null);
  const recJsonInputRef = useRef<HTMLInputElement>(null);

  const cargarEdicionPasaje = (item: TerritorioSecano) => {
    setEditandoRecorrido(null);
    setEditandoPasaje(item);
    setUsarBorradorBoveda(false);
    setTitulo(item.titulo);
    setLocalidad(item.localidad);
    setDescripcion(item.descripcion);
    setModoEspectralPub(item.modoEspectral === 'ultrasonico' ? 'ultrasonico' : 'audible');
    setArchivoAudio(null);
    setErrorMsg(null);
    setMensajeOk(null);
    setTab('publicar');
  };

  const cargarEdicionRecorrido = (rec: RecorridoCloudflare) => {
    setEditandoPasaje(null);
    setEditandoRecorrido(rec);
    setRecTitulo(rec.titulo);
    setRecLocalidad(rec.localidad);
    setRecSubtitulo(rec.subtitulo || '');
    setRecEcosistema(rec.ecosistema || 'Litoral y quebradas costeras');
    setRecCoordenadas(rec.coordenadasGeo || '34°23′S 72°00′W');
    setRecDescripcion(rec.descripcion || '');
    setRecCamaraModelo(rec.camaraModelo || '');
    setRecGrabadoraAudio(rec.grabadoraAudio || '');
    setRecYawInicial(rec.yawInicial ?? 0);
    setRecHotspotsJson(
      rec.hotspots && rec.hotspots.length > 0 ? JSON.stringify(rec.hotspots, null, 2) : '[]',
    );
    setRecPanoramaFile(null);
    setRecAudioFile(null);
    setRecJsonFile(null);
    setErrorMsg(null);
    setMensajeOk(null);
    setTab('publicar-recorrido');
  };

  const cancelarEdicion = () => {
    setEditandoPasaje(null);
    setEditandoRecorrido(null);
    setTitulo('');
    setDescripcion('');
    setArchivoAudio(null);
    setRecTitulo('');
    setRecSubtitulo('');
    setRecDescripcion('');
    setRecCamaraModelo('');
    setRecGrabadoraAudio('');
    setRecYawInicial(0);
    setRecHotspotsJson('');
    setRecPanoramaFile(null);
    setRecAudioFile(null);
    setRecJsonFile(null);
  };

  useEffect(() => {
    if (!abierto) return;
    setAuthError(null);
    setErrorMsg(null);
    setMensajeOk(null);
    setCargandoEstado(true);
    obtenerEstadoAdmin()
      .then((res) => setEstado(res))
      .finally(() => setCargandoEstado(false));
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    if (edicionPasajeInicial) {
      cargarEdicionPasaje(edicionPasajeInicial);
      return;
    }
    if (edicionRecorridoInicial) {
      cargarEdicionRecorrido(edicionRecorridoInicial);
      return;
    }
    if (borradorInicial) {
      setEditandoPasaje(null);
      setEditandoRecorrido(null);
      setTab('publicar');
      setUsarBorradorBoveda(true);
      setTitulo(borradorInicial.pasaje.titulo);
      setLocalidad(borradorInicial.pasaje.localidad);
      setDescripcion(borradorInicial.pasaje.descripcion);
      setModoEspectralPub(
        borradorInicial.pasaje.modoEspectral === 'ultrasonico' ? 'ultrasonico' : 'audible',
      );
      setArchivoAudio(null);
    } else {
      setEditandoPasaje(null);
      setEditandoRecorrido(null);
      setUsarBorradorBoveda(false);
      setModoEspectralPub('audible');
      setTab(modoInicial === 'recorrido' ? 'publicar-recorrido' : 'publicar');
    }
  }, [abierto, borradorInicial, edicionPasajeInicial, edicionRecorridoInicial, modoInicial]);

  if (!abierto) return null;

  const requiereConfigInicial = Boolean(
    estado?.disponible && !estado.envConfigured && !estado.claimed,
  );
  const bindingsCompletos = Boolean(estado?.disponible && estado.hasD1 && estado.hasR2);
  const enVistaLocal = Boolean(!cargandoEstado && !estado?.disponible);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmed = passcode.trim();
    if (!trimmed) {
      setAuthError('Ingresa la clave de acceso.');
      return;
    }

    setAuthCargando(true);
    try {
      if (!estado?.disponible) {
        if (trimmed.length < 4) {
          throw new Error('Ingresa una clave de al menos 4 caracteres.');
        }
        const guardada = leerCredencialLocal();
        if (!guardada) {
          const salt = crypto.getRandomValues(new Uint8Array(16));
          const hashHex = await deriveLocalPbkdf2Hex(trimmed, salt);
          localStorage.setItem(
            LOCAL_ADMIN_STORAGE_KEY,
            JSON.stringify({ saltHex: bytesToHex(salt), hashHex }),
          );
          setTieneClaveLocal(true);
        } else {
          const candidateHex = await deriveLocalPbkdf2Hex(trimmed, hexToBytes(guardada.saltHex));
          if (candidateHex !== guardada.hashHex) {
            throw new Error(
              'La clave ingresada no coincide con la registrada en esta vista previa local.',
            );
          }
        }
        onAutenticado({
          token: 'local-preview',
          expiresAt: Date.now() + 8 * 60 * 60 * 1000,
        });
      } else if (requiereConfigInicial) {
        if (trimmed.length < 8) {
          throw new Error('La clave inicial debe tener al menos 8 caracteres.');
        }
        if (passcode !== passcodeConfirm) {
          throw new Error('Las claves ingresadas no coinciden.');
        }
        const nuevaSesion = await configurarClaveAdmin(trimmed);
        onAutenticado(nuevaSesion);
      } else {
        const nuevaSesion = await iniciarSesionAdmin(passcode);
        onAutenticado(nuevaSesion);
      }
      setPasscode('');
      setPasscodeConfirm('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error de autenticación.');
    } finally {
      setAuthCargando(false);
    }
  };

  const handleRestablecerClaveLocal = () => {
    try {
      localStorage.removeItem(LOCAL_ADMIN_STORAGE_KEY);
    } catch {
      // Ignorar
    }
    setTieneClaveLocal(false);
    setAuthError(null);
    setPasscode('');
  };

  const handlePublicar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sesion || publicando) return;
    setErrorMsg(null);
    setMensajeOk(null);

    if (!bindingsCompletos) {
      setErrorMsg(
        'Cloudflare R2 y D1 deben estar enlazados en el Worker para publicar de forma permanente.',
      );
      return;
    }

    const tituloFinal = titulo.trim();
    const localidadFinal = localidad.trim();
    const descFinal = descripcion.trim();

    if (!tituloFinal || !localidadFinal) {
      setErrorMsg('Completa el título y la localidad del pasaje.');
      return;
    }

    if (!editandoPasaje && !usarBorradorBoveda && !archivoAudio) {
      setErrorMsg('Selecciona un archivo de audio (.wav, .mp3 o .ogg).');
      return;
    }

    setPublicando(true);
    try {
      let pasajeListo: PasajeJSON | undefined;
      let audioBlob: Blob | null = null;
      let ext: 'wav' | 'mp3' | 'ogg' | 'webm' = 'wav';

      if (usarBorradorBoveda && borradorInicial) {
        pasajeListo = borradorInicial.pasaje;
        if (borradorInicial.audioBuffer) {
          setProgresoTexto('Codificando audio limpio desde la Bóveda 360°…');
          const preparado = await prepararAudioParaR2(borradorInicial.audioBuffer, null);
          audioBlob = preparado.blob;
          ext = preparado.ext;
        }
      } else if (archivoAudio) {
        setProgresoTexto('Analizando micro-ventanas acústicas en el navegador…');
        const rawBuf = await archivoAudio.arrayBuffer();
        const refTerr = TERRITORIOS_SECANO.find(
          (t) => t.localidad.toLowerCase() === localidadFinal.toLowerCase(),
        );
        const esUltra = modoEspectralPub === 'ultrasonico';
        let decodedBuf: AudioBuffer | null = null;
        pasajeListo = await procesarPasajeAudio(rawBuf, {
          id: editandoPasaje?.id || `${esUltra ? 'ultra' : 'pub'}-${Date.now()}`,
          titulo: tituloFinal,
          localidad: localidadFinal,
          descripcion: descFinal || `Registro de campo en ${localidadFinal}.`,
          especiesReferencia: refTerr?.especies ?? TERRITORIOS_SECANO[0].especies,
          modoEspectral: modoEspectralPub,
          preservarSampleRateNativo: esUltra,
          onAudioDecoded: (buf) => {
            decodedBuf = buf;
          },
        });
        setProgresoTexto('Preparando pista de audio para Cloudflare R2…');
        const preparado = await prepararAudioParaR2(decodedBuf, archivoAudio);
        audioBlob = preparado.blob;
        ext = preparado.ext;
      }

      if (editandoPasaje) {
        const tipoRegistroEdit: TipoRegistroPasaje =
          editandoPasaje.tipoRegistro === 'especie' ? 'especie' : 'pasaje';

        const resUpdate = await actualizarPasajeCloudflare({
          token: sesion.token,
          id: editandoPasaje.id,
          titulo: tituloFinal,
          localidad: localidadFinal,
          descripcion: descFinal || editandoPasaje.descripcion,
          pasaje: pasajeListo,
          audioBlob,
          audioExtension: ext,
          tipoRegistro: tipoRegistroEdit,
          especieNombre: editandoPasaje.especieNombre || '',
          especieCientifica: editandoPasaje.especieCientifica || '',
          fichaEspecie: editandoPasaje.fichaEspecie,
          onProgress: (msg) => setProgresoTexto(msg),
        });

        await onCatalogoActualizado();
        setMensajeOk(`Registro «${resUpdate.id}» actualizado correctamente en R2 y D1.`);
        cancelarEdicion();
        setUsarBorradorBoveda(false);
        return;
      }

      if (!pasajeListo || !audioBlob) {
        throw new Error('No hay fuente de audio seleccionada.');
      }

      const tipoRegistroFinal: TipoRegistroPasaje =
        usarBorradorBoveda && borradorInicial?.tipoRegistro === 'especie'
          ? 'especie'
          : pasajeListo.tipoRegistro === 'especie'
            ? 'especie'
            : 'pasaje';

      const especieNombreFinal =
        usarBorradorBoveda && borradorInicial
          ? borradorInicial.especieNombre || borradorInicial.fichaEspecie?.nombreComun || ''
          : '';
      const especieCientificaFinal =
        usarBorradorBoveda && borradorInicial
          ? borradorInicial.especieCientifica || borradorInicial.fichaEspecie?.nombreCientifico || ''
          : '';
      const fichaFinal =
        usarBorradorBoveda && borradorInicial
          ? borradorInicial.fichaEspecie || borradorInicial.pasaje.especiePrincipal
          : undefined;

      const resultado = await publicarPasajeCloudflare({
        token: sesion.token,
        titulo: tituloFinal,
        localidad: localidadFinal,
        descripcion: descFinal || `Registro de campo en ${localidadFinal}.`,
        pasaje: pasajeListo,
        audioBlob,
        audioExtension: ext,
        tipoRegistro: tipoRegistroFinal,
        especieNombre: especieNombreFinal,
        especieCientifica: especieCientificaFinal,
        fichaEspecie: fichaFinal,
        onProgress: (msg) => setProgresoTexto(msg),
      });

      await onCatalogoActualizado();
      setMensajeOk(
        tipoRegistroFinal === 'especie'
          ? `Registro individual de especie publicado en R2 y D1 (${resultado.id}).`
          : `Pasaje publicado en R2 y D1 (${resultado.id}).`,
      );
      setTitulo('');
      setDescripcion('');
      setArchivoAudio(null);
      setUsarBorradorBoveda(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar el pasaje en Cloudflare.',
      );
    } finally {
      setPublicando(false);
      setProgresoTexto(null);
    }
  };

  const handlePublicarRecorrido = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sesion || publicando) return;
    setErrorMsg(null);
    setMensajeOk(null);

    if (!bindingsCompletos) {
      setErrorMsg(
        'Cloudflare R2 y D1 deben estar enlazados en el Worker para publicar recorridos 360°.',
      );
      return;
    }

    if (!recTitulo.trim() || !recLocalidad.trim() || (!editandoRecorrido && !recPanoramaFile)) {
      setErrorMsg(
        editandoRecorrido
          ? 'Completa el título y la localidad del recorrido 360°.'
          : 'Completa título, localidad y selecciona la imagen o video 360° equirectangular.',
      );
      return;
    }

    setPublicando(true);
    try {
      let hotspotsSerializados = '[]';
      if (recHotspotsJson.trim()) {
        const parsedHotspots = JSON.parse(recHotspotsJson.trim());
        if (!Array.isArray(parsedHotspots)) {
          throw new Error('Hotspots JSON debe ser un arreglo JSON válido ([...]).');
        }
        hotspotsSerializados = JSON.stringify(parsedHotspots);
      }

      let pasajeJson: PasajeJSON | null = null;
      if (recJsonFile) {
        setProgresoTexto('Validando constelación sonora pasaje.json…');
        const txt = await recJsonFile.text();
        pasajeJson = validarPasajeJSON(JSON.parse(txt));
      }

      if (editandoRecorrido) {
        const resUpdate = await actualizarRecorridoCloudflare({
          token: sesion.token,
          id: editandoRecorrido.id,
          titulo: recTitulo.trim(),
          localidad: recLocalidad.trim(),
          subtitulo:
            recSubtitulo.trim() || `Inmersión territorial en ${recLocalidad.trim()}`,
          ecosistema: recEcosistema.trim() || 'Secano Costero',
          coordenadasGeo: recCoordenadas.trim() || '34°24′S 72°00′W',
          descripcion:
            recDescripcion.trim() ||
            `Recorrido visual 360° y paisaje sonoro registrado en ${recLocalidad.trim()}.`,
          camaraModelo: recCamaraModelo.trim(),
          grabadoraAudio: recGrabadoraAudio.trim(),
          yawInicial: recYawInicial,
          hotspotsJson: hotspotsSerializados,
          panoramaFile: recPanoramaFile,
          audioFile: recAudioFile,
          pasajeJson,
          onProgress: (msg) => setProgresoTexto(msg),
        });

        await onCatalogoActualizado();
        setMensajeOk(`Recorrido 360° «${resUpdate.id}» actualizado en R2 y D1.`);
        cancelarEdicion();
        return;
      }

      if (!recPanoramaFile) {
        throw new Error('Selecciona el panorama equirectangular 360°.');
      }

      const resultado = await publicarRecorridoCloudflare({
        token: sesion.token,
        titulo: recTitulo.trim(),
        localidad: recLocalidad.trim(),
        subtitulo: recSubtitulo.trim() || `Inmersión territorial en ${recLocalidad.trim()}`,
        ecosistema: recEcosistema.trim() || 'Secano Costero',
        coordenadasGeo: recCoordenadas.trim() || '34°24′S 72°00′W',
        descripcion:
          recDescripcion.trim() ||
          `Recorrido visual 360° y paisaje sonoro registrado en ${recLocalidad.trim()}.`,
        camaraModelo: recCamaraModelo.trim(),
        grabadoraAudio: recGrabadoraAudio.trim(),
        yawInicial: recYawInicial,
        hotspotsJson: hotspotsSerializados,
        panoramaFile: recPanoramaFile,
        audioFile: recAudioFile,
        pasajeJson,
        onProgress: (msg) => setProgresoTexto(msg),
      });

      await onCatalogoActualizado();
      setMensajeOk(`Recorrido 360° publicado en R2 y D1 (${resultado.id}).`);
      cancelarEdicion();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar el recorrido 360° en Cloudflare.',
      );
    } finally {
      setPublicando(false);
      setProgresoTexto(null);
    }
  };

  const handleEliminarPasaje = async (id: string, tipoRegistro?: TipoRegistroPasaje) => {
    if (!sesion || eliminandoId) return;
    setErrorMsg(null);
    setMensajeOk(null);
    setEliminandoId(id);
    try {
      await eliminarPasajeCloudflare(sesion.token, id, tipoRegistro);
      await onCatalogoActualizado();
      setMensajeOk(`Registro «${id}» eliminado de D1 y R2.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al eliminar el pasaje.');
    } finally {
      setEliminandoId(null);
    }
  };

  const handleEliminarRecorrido = async (id: string) => {
    if (!sesion || eliminandoId) return;
    setErrorMsg(null);
    setMensajeOk(null);
    setEliminandoId(id);
    try {
      await eliminarRecorridoCloudflare(sesion.token, id);
      await onCatalogoActualizado();
      setMensajeOk(`Recorrido 360° «${id}» eliminado de D1 y R2.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al eliminar el recorrido.');
    } finally {
      setEliminandoId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1914]/82 p-4 sm:p-6"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden border border-[#c8a642]/45 bg-[#f7f4eb] text-[#1b362d] shadow-2xl">
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-[#1b362d]/15 bg-[#f2eee1] px-6 py-4">
          <div className="flex items-center gap-3">
            <LogoAnida className="h-9 w-auto object-contain shrink-0" />
            <div>
              <p className="text-[11px] uppercase tracking-widest text-[#1b362d]/60">
                Cuidado del Archivo · Modo Administrador
              </p>
              <h2
                id="admin-modal-title"
                className="font-editorial text-2xl font-semibold text-[#1b362d] leading-tight"
              >
                Archivo Cloudflare R2 + D1
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {sesion && onAbrirBitacora && (
              <button
                type="button"
                onClick={onAbrirBitacora}
                className="inline-flex items-center gap-1.5 border border-[#c8a642] bg-[#1b362d] px-3 py-1.5 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#13261f] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#c8a642]" />
                <span>Bitácora I+D y Manuales</span>
              </button>
            )}
            {sesion && (
              <button
                type="button"
                onClick={onCerrarSesion}
                title="Cerrar sesión de administrador"
                className="inline-flex items-center gap-1.5 border border-[#1b362d]/25 px-3 py-1.5 text-xs text-[#1b362d] transition-colors hover:border-[#1b362d] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Salir</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar panel de administración"
              className="p-1.5 text-[#1b362d]/70 hover:text-[#1b362d] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Estado de bindings Cloudflare */}
        <div className="border-b border-[#1b362d]/12 bg-[#fbf9f3] px-6 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
          {cargandoEstado ? (
            <span className="text-[#1b362d]/65">Verificando conexión con Cloudflare Workers…</span>
          ) : !estado?.disponible ? (
            <span className="text-[#7c2d12]">
              Vista previa local: R2 y D1 estarán activos al desplegar con{' '}
              <span className="font-medium">wrangler deploy</span>.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-4 text-[#1b362d]/80">
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-[#c8a642]" />
                D1: {estado.hasD1 ? 'Conectado' : 'Sin binding DB'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CloudUpload className="h-3.5 w-3.5 text-[#c8a642]" />
                R2: {estado.hasR2 ? 'Conectado' : 'Sin binding BUCKET'}
              </span>
            </div>
          )}
        </div>

        {/* Contenido scrollable */}
        <div className="overflow-y-auto px-6 py-5">
          {!sesion ? (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div className="flex items-start gap-3 border border-[#c8a642]/35 bg-[#fbf9f3] p-4">
                <Lock className="mt-0.5 h-4 w-4 text-[#c8a642] shrink-0" />
                <p className="text-xs leading-relaxed text-[#1b362d]/80">
                  {enVistaLocal
                    ? tieneClaveLocal
                      ? 'En vista previa local, ingresa la clave que registraste en este navegador para abrir el Visor de Administrador y la Bitácora I+D.'
                      : 'En vista previa local aún no hay una clave guardada en este navegador: escribe la clave que desees usar (ej. la misma que usarás en producción) y pulsa Desbloquear para registrarla localmente.'
                    : requiereConfigInicial
                      ? 'Aún no se ha configurado ADMIN_PASSCODE como secreto del Worker. Define una clave inicial de administrador (mínimo 8 caracteres) para habilitar la publicación permanente en R2 y D1.'
                      : 'Ingresa la clave de administrador (ADMIN_PASSCODE) para habilitar la publicación y gestión permanente de pasajes sonoros y recorridos 360° en Cloudflare R2 y D1.'}
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="border border-[#9a3412]/35 bg-[#9a3412]/10 px-4 py-2.5 text-xs text-[#7c2d12]"
                >
                  {authError}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="admin-passcode-input"
                    className="block text-xs font-medium text-[#1b362d]/80"
                  >
                    {requiereConfigInicial ? 'Nueva clave de administrador' : 'Clave de administrador'}
                  </label>
                  {enVistaLocal && tieneClaveLocal && (
                    <button
                      type="button"
                      onClick={handleRestablecerClaveLocal}
                      className="text-[11px] text-[#9a7b24] underline hover:text-[#1b362d] cursor-pointer"
                    >
                      Restablecer clave local
                    </button>
                  )}
                </div>
                <input
                  id="admin-passcode-input"
                  type="password"
                  autoComplete="current-password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="••••••••"
                  className="w-full border border-[#1b362d]/25 bg-white px-3.5 py-2.5 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                />
              </div>

              {requiereConfigInicial && (
                <div>
                  <label
                    htmlFor="admin-passcode-confirm"
                    className="block text-xs font-medium text-[#1b362d]/80 mb-1.5"
                  >
                    Confirmar clave
                  </label>
                  <input
                    id="admin-passcode-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={passcodeConfirm}
                    onChange={(e) => setPasscodeConfirm(e.target.value)}
                    placeholder="••••••••"
                    className="w-full border border-[#1b362d]/25 bg-white px-3.5 py-2.5 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={authCargando || cargandoEstado}
                  className="inline-flex items-center gap-2 rounded-sm bg-[#1b362d] px-5 py-2.5 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#13261f] disabled:opacity-45 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5 text-[#c8a642]" />
                  <span>
                    {authCargando
                      ? 'Verificando…'
                      : enVistaLocal
                        ? tieneClaveLocal
                          ? 'Desbloquear Visor Admin'
                          : 'Registrar clave y desbloquear'
                        : requiereConfigInicial
                          ? 'Guardar clave e ingresar'
                          : 'Desbloquear publicación'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Pestañas Admin + acceso directo a Documentación I+D */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1b362d]/15 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('publicar')}
                    className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      tab === 'publicar'
                        ? 'bg-[#1b362d] text-[#f7f4eb]'
                        : 'text-[#1b362d]/75 hover:text-[#1b362d]'
                    }`}
                  >
                    {editandoPasaje ? 'Editar Pasaje' : 'Publicar Pasaje'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('publicar-recorrido')}
                    className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      tab === 'publicar-recorrido'
                        ? 'bg-[#1b362d] text-[#f7f4eb]'
                        : 'text-[#1b362d]/75 hover:text-[#1b362d]'
                    }`}
                  >
                    {editandoRecorrido ? 'Editar Recorrido 360°' : 'Publicar Recorrido 360°'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('catalogo')}
                    className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      tab === 'catalogo'
                        ? 'bg-[#1b362d] text-[#f7f4eb]'
                        : 'text-[#1b362d]/75 hover:text-[#1b362d]'
                    }`}
                  >
                    Archivo D1 ({pasajesD1.length + recorridosD1.length})
                  </button>
                </div>

                {onAbrirBitacora && (
                  <button
                    type="button"
                    onClick={onAbrirBitacora}
                    className="inline-flex items-center gap-1.5 border border-[#c8a642]/70 bg-[#fbf9f3] px-3 py-1.5 text-xs font-medium text-[#1b362d] transition-colors hover:border-[#1b362d] hover:bg-[#f2eee1] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#9a7b24]" />
                    <span>Metodología, Manuales y Utilidades</span>
                  </button>
                )}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="border border-[#9a3412]/35 bg-[#9a3412]/10 px-4 py-2.5 text-xs text-[#7c2d12]"
                >
                  {errorMsg}
                </div>
              )}

              {mensajeOk && (
                <div
                  role="status"
                  className="border border-[#1b362d]/30 bg-[#8ba89c]/20 px-4 py-2.5 text-xs text-[#1b362d]"
                >
                  {mensajeOk}
                </div>
              )}

              {tab === 'publicar' ? (
                <form onSubmit={handlePublicar} className="space-y-4">
                  {editandoPasaje && (
                    <div className="flex items-center justify-between gap-3 border border-[#c8a642]/60 bg-[#fbf9f3] px-4 py-3 text-xs">
                      <div>
                        <p className="font-medium text-[#1b362d]">
                          Editando registro D1: {editandoPasaje.titulo}
                        </p>
                        <p className="text-[#1b362d]/70">
                          ID: {editandoPasaje.id} · Solo reemplaza el audio si deseas subir una pista nueva.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={cancelarEdicion}
                        className="border border-[#1b362d]/25 px-2.5 py-1 text-[11px] text-[#1b362d] hover:border-[#1b362d] cursor-pointer shrink-0"
                      >
                        Cancelar edición
                      </button>
                    </div>
                  )}

                  {borradorInicial && (
                    <div className="flex items-center justify-between gap-3 border border-[#c8a642]/50 bg-[#fbf9f3] px-4 py-3 text-xs">
                      <div>
                        <p className="font-medium text-[#1b362d]">
                          {borradorInicial.tipoRegistro === 'especie' && borradorInicial.especieNombre
                            ? `Registro individual de especie: ${borradorInicial.especieNombre}`
                            : 'Fuente activa desde la Bóveda 360°'}
                        </p>
                        <p className="text-[#1b362d]/70">
                          {borradorInicial.pasaje.ventanas.filter((v) => v.activa !== false).length}{' '}
                          nodos activos listos para guardar con su audio limpio
                          {borradorInicial.especieCientifica
                            ? ` · ${borradorInicial.especieCientifica}`
                            : '.'}
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={usarBorradorBoveda}
                          onChange={(e) => setUsarBorradorBoveda(e.target.checked)}
                          className="accent-[#1b362d]"
                        />
                        <span>Usar edición actual</span>
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="pub-titulo"
                        className="block text-xs font-medium text-[#1b362d]/80 mb-1.5"
                      >
                        Título del pasaje *
                      </label>
                      <input
                        id="pub-titulo"
                        type="text"
                        value={titulo}
                        onChange={(e) => setTitulo(e.target.value)}
                        placeholder="Ej. Amanecer en Humedal Petrel"
                        className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="pub-localidad"
                        className="block text-xs font-medium text-[#1b362d]/80 mb-1.5"
                      >
                        Localidad *
                      </label>
                      <input
                        id="pub-localidad"
                        type="text"
                        list="localidades-secano-list"
                        value={localidad}
                        onChange={(e) => setLocalidad(e.target.value)}
                        placeholder="Pichilemu, Cáhuil…"
                        className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      />
                      <datalist id="localidades-secano-list">
                        {TERRITORIOS_SECANO.map((t) => (
                          <option key={t.id} value={t.localidad} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="pub-descripcion"
                      className="block text-xs font-medium text-[#1b362d]/80 mb-1.5"
                    >
                      Descripción editorial y especies
                    </label>
                    <textarea
                      id="pub-descripcion"
                      rows={2}
                      value={descripcion}
                      onChange={(e) => setDescripcion(e.target.value)}
                      placeholder="Coro matinal costero, brisa moderada y presencia de aves de totoral…"
                      className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>

                  {!usarBorradorBoveda && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'audible', label: 'Paisaje Audible (20 Hz – 20 kHz)' },
                            { id: 'ultrasonico', label: 'Espectro Ultrasónico (20 – 96 kHz)' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setModoEspectralPub(opt.id)}
                            className={`border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                              modoEspectralPub === opt.id
                                ? 'border-[#1b362d] bg-[#1b362d] text-[#f7f4eb]'
                                : 'border-[#1b362d]/20 bg-white text-[#1b362d]/75 hover:border-[#c8a642]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".wav,.mp3,.ogg,audio/*"
                        className="hidden"
                        onChange={(e) => setArchivoAudio(e.target.files?.[0] || null)}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full border border-dashed border-[#1b362d]/30 bg-white px-4 py-3 text-left text-xs transition-colors hover:border-[#c8a642] cursor-pointer"
                      >
                        <span className="flex items-center gap-2 font-medium text-[#1b362d]">
                          <FileAudio className="h-4 w-4 text-[#c8a642]" />
                          {archivoAudio
                            ? archivoAudio.name
                            : editandoPasaje
                              ? 'Conservar audio actual en R2 o seleccionar nuevo (.wav, .mp3, .ogg)'
                              : modoEspectralPub === 'ultrasonico'
                                ? 'Seleccionar WAV ultrasónico nativo (96 / 192 kHz)'
                                : 'Seleccionar archivo de audio (.wav, .mp3, .ogg)'}
                        </span>
                      </button>
                    </div>
                  )}

                  {progresoTexto && (
                    <p className="text-xs text-[#1b362d]/75 font-medium">{progresoTexto}</p>
                  )}

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={publicando || !bindingsCompletos}
                      className="inline-flex items-center gap-2 rounded-sm bg-[#1b362d] px-5 py-2.5 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#13261f] disabled:opacity-45 cursor-pointer"
                    >
                      <CloudUpload className="h-4 w-4 text-[#c8a642]" />
                      <span>
                        {publicando
                          ? 'Guardando…'
                          : editandoPasaje
                            ? 'Actualizar pasaje en R2 + D1'
                            : 'Guardar pasaje en R2 + D1'}
                      </span>
                    </button>
                  </div>
                </form>
              ) : tab === 'publicar-recorrido' ? (
                <form onSubmit={handlePublicarRecorrido} className="space-y-4">
                  {editandoRecorrido && (
                    <div className="flex items-center justify-between gap-3 border border-[#c8a642]/60 bg-[#fbf9f3] px-4 py-3 text-xs">
                      <div>
                        <p className="font-medium text-[#1b362d]">
                          Editando recorrido 360° D1: {editandoRecorrido.titulo}
                        </p>
                        <p className="text-[#1b362d]/70">
                          ID: {editandoRecorrido.id} · Puedes editar hotspots, yaw, metadatos o reemplazar medios.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={cancelarEdicion}
                        className="border border-[#1b362d]/25 px-2.5 py-1 text-[11px] text-[#1b362d] hover:border-[#1b362d] cursor-pointer shrink-0"
                      >
                        Cancelar edición
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#1b362d]/80 mb-1.5">
                        Título del recorrido 360° *
                      </label>
                      <input
                        type="text"
                        value={recTitulo}
                        onChange={(e) => setRecTitulo(e.target.value)}
                        placeholder="Ej. Punta de Lobos al Amanecer"
                        className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1b362d]/80 mb-1.5">
                        Localidad *
                      </label>
                      <input
                        type="text"
                        list="localidades-secano-list"
                        value={recLocalidad}
                        onChange={(e) => setRecLocalidad(e.target.value)}
                        className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#1b362d]/80 mb-1.5">
                        Ecosistema
                      </label>
                      <input
                        type="text"
                        value={recEcosistema}
                        onChange={(e) => setRecEcosistema(e.target.value)}
                        className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1b362d]/80 mb-1.5">
                        Coordenadas
                      </label>
                      <input
                        type="text"
                        value={recCoordenadas}
                        onChange={(e) => setRecCoordenadas(e.target.value)}
                        className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#1b362d]/80 mb-1.5">
                      Descripción territorial
                    </label>
                    <textarea
                      rows={2}
                      value={recDescripcion}
                      onChange={(e) => setRecDescripcion(e.target.value)}
                      placeholder="Mirador sobre acantilados con presencia de aves marinas…"
                      className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#1b362d]/80 mb-1.5">
                        Cámara / Rig 360°
                      </label>
                      <input
                        type="text"
                        list="camaras-360-list"
                        value={recCamaraModelo}
                        onChange={(e) => setRecCamaraModelo(e.target.value)}
                        placeholder="Insta360 X4, GoPro MAX, DJI, Rig Pro…"
                        className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      />
                      <datalist id="camaras-360-list">
                        <option value="Insta360 X4" />
                        <option value="Insta360 X3" />
                        <option value="GoPro MAX" />
                        <option value="DJI Osmo 360" />
                        <option value="Rig Pro Multicámara" />
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#1b362d]/80 mb-1.5">
                        Grabadora de Audio
                      </label>
                      <input
                        type="text"
                        list="grabadoras-360-list"
                        value={recGrabadoraAudio}
                        onChange={(e) => setRecGrabadoraAudio(e.target.value)}
                        placeholder="Zoom H3-VR, interna, externa…"
                        className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      />
                      <datalist id="grabadoras-360-list">
                        <option value="Zoom H3-VR (Ambisonics)" />
                        <option value="Zoom F3 (32-bit float)" />
                        <option value="Interna cámara" />
                        <option value="Grabadora externa" />
                      </datalist>
                    </div>
                  </div>

                  <div className="border border-[#1b362d]/15 bg-[#fbf9f3] px-4 py-3">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <label htmlFor="admin-rec-yaw" className="font-medium text-[#1b362d]/80">
                        Calibración de Horizonte (Yaw inicial)
                      </label>
                      <span className="font-mono tabular-nums text-[#9a7b24]">
                        {recYawInicial > 0 ? `+${recYawInicial}°` : `${recYawInicial}°`}
                      </span>
                    </div>
                    <input
                      id="admin-rec-yaw"
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={recYawInicial}
                      onChange={(e) => setRecYawInicial(Number(e.target.value))}
                      className="w-full accent-[#c8a642] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-[#1b362d]/80">
                        Hotspots JSON (opcional)
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setRecHotspotsJson(
                            JSON.stringify(
                              [
                                {
                                  id: 'hs-1',
                                  titulo: 'Mirador costero',
                                  subtitulo: 'Punto de escucha',
                                  descripcion: 'Observación de fauna y oleaje.',
                                  azimutGrados: 20,
                                  elevacionGrados: -5,
                                  especiesDestacadas: ['Tenca (Mimus thenca)'],
                                  icono: 'fauna',
                                },
                              ],
                              null,
                              2,
                            ),
                          )
                        }
                        className="text-[11px] text-[#9a7b24] underline hover:text-[#1b362d] cursor-pointer"
                      >
                        Insertar plantilla
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={recHotspotsJson}
                      onChange={(e) => setRecHotspotsJson(e.target.value)}
                      placeholder='[{"id":"hs-1","titulo":"Mirador","subtitulo":"...","descripcion":"...","azimutGrados":20,"elevacionGrados":-5}]'
                      className="w-full border border-[#1b362d]/20 bg-white px-3 py-2 font-mono text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <p className="text-[11px] text-[#1b362d]/65">
                      Recomendación técnica: exportación equirectangular <span className="font-medium">2:1 (máx. 4K H.264)</span>.
                    </p>
                    <input
                      ref={recPanoramaInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.mov,image/*,video/*"
                      className="hidden"
                      onChange={(e) => setRecPanoramaFile(e.target.files?.[0] || null)}
                    />
                    <button
                      type="button"
                      onClick={() => recPanoramaInputRef.current?.click()}
                      className="w-full border border-dashed border-[#1b362d]/30 bg-white px-4 py-3 text-left text-xs transition-colors hover:border-[#c8a642] cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#1b362d]">
                        <ImageIcon className="h-4 w-4 text-[#c8a642]" />
                        {recPanoramaFile
                          ? recPanoramaFile.name
                          : editandoRecorrido
                            ? 'Conservar panorama actual en R2 o reemplazar (.jpg, .png, .webp, .mp4, .webm, .mov)'
                            : '1. Panorama 360° equirectangular (.jpg, .png, .webp, .mp4, .webm, .mov) *'}
                      </span>
                    </button>

                    <input
                      ref={recAudioInputRef}
                      type="file"
                      accept=".wav,.mp3,.ogg,.webm,audio/*"
                      className="hidden"
                      onChange={(e) => setRecAudioFile(e.target.files?.[0] || null)}
                    />
                    <button
                      type="button"
                      onClick={() => recAudioInputRef.current?.click()}
                      className="w-full border border-dashed border-[#1b362d]/25 bg-white px-4 py-2.5 text-left text-xs transition-colors hover:border-[#c8a642] cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#1b362d]">
                        <FileAudio className="h-4 w-4 text-[#c8a642]" />
                        {recAudioFile
                          ? recAudioFile.name
                          : editandoRecorrido
                            ? 'Conservar audio actual en R2 o seleccionar nuevo (opcional)'
                            : '2. Audio ambiental sincronizado (opcional)'}
                      </span>
                    </button>

                    <input
                      ref={recJsonInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={(e) => setRecJsonFile(e.target.files?.[0] || null)}
                    />
                    <button
                      type="button"
                      onClick={() => recJsonInputRef.current?.click()}
                      className="w-full border border-dashed border-[#1b362d]/25 bg-white px-4 py-2.5 text-left text-xs transition-colors hover:border-[#c8a642] cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#1b362d]">
                        <FileJson className="h-4 w-4 text-[#c8a642]" />
                        {recJsonFile
                          ? recJsonFile.name
                          : editandoRecorrido
                            ? 'Conservar constelación actual o reemplazar pasaje.json (opcional)'
                            : '3. Constelación sonora pasaje.json (opcional)'}
                      </span>
                    </button>
                  </div>

                  {progresoTexto && (
                    <p className="text-xs text-[#1b362d]/75 font-medium">{progresoTexto}</p>
                  )}

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={publicando || !bindingsCompletos}
                      className="inline-flex items-center gap-2 rounded-sm bg-[#1b362d] px-5 py-2.5 text-xs font-medium text-[#f7f4eb] transition-colors hover:bg-[#13261f] disabled:opacity-45 cursor-pointer"
                    >
                      <Compass className="h-4 w-4 text-[#c8a642]" />
                      <span>
                        {publicando
                          ? 'Guardando…'
                          : editandoRecorrido
                            ? 'Actualizar Recorrido 360° en R2 + D1'
                            : 'Guardar Recorrido 360° en R2 + D1'}
                      </span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-[#1b362d]/60 mb-2">
                      Pasajes Sonoros en D1 ({pasajesD1.length})
                    </p>
                    {pasajesD1.length === 0 ? (
                      <p className="border border-[#1b362d]/12 bg-white px-4 py-4 text-center text-xs text-[#1b362d]/65">
                        Aún no hay pasajes sonoros guardados en D1.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {pasajesD1.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-4 border border-[#1b362d]/15 bg-white px-4 py-3"
                          >
                            <div className="min-w-0">
                              <p className="font-editorial text-lg font-semibold text-[#1b362d] truncate">
                                {item.localidad} · {item.titulo}
                              </p>
                              <p className="text-[11px] text-[#1b362d]/60 truncate">
                                {item.tipoRegistro === 'especie' && item.especieNombre
                                  ? `Registro individual (${item.especieNombre}) · `
                                  : ''}
                                {item.audioR2Key} · {item.duracionDemoSeg} s
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onCerrar();
                                  onAbrirTerritorio(item);
                                }}
                                className="border border-[#1b362d]/25 px-3 py-1 text-xs text-[#1b362d] hover:border-[#1b362d] cursor-pointer"
                              >
                                Abrir
                              </button>
                              <button
                                type="button"
                                onClick={() => cargarEdicionPasaje(item)}
                                className="inline-flex items-center gap-1 border border-[#c8a642]/50 px-2.5 py-1 text-xs text-[#1b362d] hover:border-[#1b362d] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5 text-[#9a7b24]" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                disabled={eliminandoId === item.id}
                                onClick={() => handleEliminarPasaje(item.id, item.tipoRegistro)}
                                aria-label={`Eliminar ${item.titulo}`}
                                className="inline-flex items-center gap-1 border border-[#9a3412]/30 px-2.5 py-1 text-xs text-[#7c2d12] hover:bg-[#9a3412]/10 disabled:opacity-45 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{eliminandoId === item.id ? 'Eliminando…' : 'Eliminar'}</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-[#1b362d]/60 mb-2">
                      Recorridos 360° en D1 ({recorridosD1.length})
                    </p>
                    {recorridosD1.length === 0 ? (
                      <p className="border border-[#1b362d]/12 bg-white px-4 py-4 text-center text-xs text-[#1b362d]/65">
                        Aún no hay recorridos 360° publicados en D1.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {recorridosD1.map((rec) => (
                          <div
                            key={rec.id}
                            className="flex items-center justify-between gap-4 border border-[#1b362d]/15 bg-white px-4 py-3"
                          >
                            <div className="min-w-0">
                              <p className="font-editorial text-lg font-semibold text-[#1b362d] truncate">
                                {rec.localidad} · {rec.titulo}
                              </p>
                              <p className="text-[11px] text-[#1b362d]/60 truncate">
                                {rec.panoramaTipo} · {rec.panoramaR2Key}
                                {rec.camaraModelo ? ` · ${rec.camaraModelo}` : ''}
                                {rec.grabadoraAudio ? ` · ${rec.grabadoraAudio}` : ''}
                                {(rec.yawInicial ?? 0) !== 0 ? ` · Yaw ${rec.yawInicial}°` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onCerrar();
                                  onAbrirRecorrido(rec);
                                }}
                                className="border border-[#1b362d]/25 px-3 py-1 text-xs text-[#1b362d] hover:border-[#1b362d] cursor-pointer"
                              >
                                Explorar
                              </button>
                              <button
                                type="button"
                                onClick={() => cargarEdicionRecorrido(rec)}
                                className="inline-flex items-center gap-1 border border-[#c8a642]/50 px-2.5 py-1 text-xs text-[#1b362d] hover:border-[#1b362d] cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5 text-[#9a7b24]" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                disabled={eliminandoId === rec.id}
                                onClick={() => handleEliminarRecorrido(rec.id)}
                                aria-label={`Eliminar ${rec.titulo}`}
                                className="inline-flex items-center gap-1 border border-[#9a3412]/30 px-2.5 py-1 text-xs text-[#7c2d12] hover:bg-[#9a3412]/10 disabled:opacity-45 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{eliminandoId === rec.id ? 'Eliminando…' : 'Eliminar'}</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
