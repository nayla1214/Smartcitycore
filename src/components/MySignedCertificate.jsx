import {
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  FiAward,
  FiCheckCircle,
  FiClock,
  FiDownload,
  FiRefreshCw,
} from 'react-icons/fi';

import { AuthContext } from '../context/AuthContext';
import { api } from '../services/api';

import {
  downloadCertificateFile,
} from '../services/certificateFiles';

import styles from './MySignedCertificate.module.css';

export default function MySignedCertificate({ onRefresh }) {
  const { user } = useContext(AuthContext);

  const identity = String(user?.id ?? user?._id ?? '');

  const generation = useRef(0);
  const downloadLock = useRef(false);

  const [retry, setRetry] = useState(0);
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadError, setDownloadError] = useState('');

  const [state, setState] = useState({
    identity: '',
    loading: true,
    rows: [],
    error: '',
  });

  useEffect(() => {
    const ticket = ++generation.current;

    setState({
      identity,
      loading: true,
      rows: [],
      error: '',
    });

    setDownloadError('');

    const load = async () => {
      try {
        const rows = await api.get('/certificates');

        if (!Array.isArray(rows)) {
          throw new Error(
            'No se pudieron consultar los certificados.'
          );
        }

        if (ticket !== generation.current) return;

        setState({
          identity,
          loading: false,
          rows,
          error: '',
        });
      } catch (error) {
        if (ticket !== generation.current) return;

        setState({
          identity,
          loading: false,
          rows: [],
          error:
            error.message ||
            'No se pudo consultar tu certificado.',
        });
      }
    };

    load();

    return () => {
      generation.current += 1;
    };
  }, [identity, retry]);

  const download = async (certificate) => {
    if (downloadLock.current) return;

    downloadLock.current = true;
    setDownloadingId(certificate.id);
    setDownloadError('');

    const ticket = generation.current;

    try {
      await downloadCertificateFile(
        `/certificates/${certificate.id}/signed/download`,
        `certificado-${certificate.unique_code}-firmado.pdf`
      );
    } catch (error) {
      if (ticket === generation.current) {
        setDownloadError(
          error.message || 'No se pudo descargar el PDF.'
        );
      }
    } finally {
      downloadLock.current = false;
      setDownloadingId(null);
    }
  };

  const loading =
    state.identity !== identity || state.loading;

  const rows =
    state.identity === identity ? state.rows : [];

  const busy = downloadingId !== null;

  const refresh = () => {
    if (loading || busy) return;

    setRetry((current) => current + 1);
    onRefresh?.();
  };

  return (
    <section
      className={styles.panel}
      aria-label="Mis certificados"
    >
      <header className={styles.header}>
        <div className={styles.heading}>
          <span className={styles.headingIcon}>
            <FiAward aria-hidden="true" />
          </span>

          <h2>Mi certificado</h2>
        </div>

        <button
          type="button"
          className={styles.refresh}
          onClick={refresh}
          disabled={loading || busy}
          aria-label="Actualizar estado del certificado"
          title="Actualizar estado"
        >
          <FiRefreshCw
            aria-hidden="true"
            className={loading ? styles.spinning : ''}
          />
        </button>
      </header>

      {loading && (
        <div className={styles.empty} role="status">
          <span className={styles.emptyIcon}>
            <FiAward aria-hidden="true" />
          </span>

          <p>Consultando certificado…</p>
        </div>
      )}

      {!loading && state.error && (
        <div className={styles.error} role="alert">
          {state.error}
        </div>
      )}

      {!loading &&
        !state.error &&
        rows.length === 0 && (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <FiAward aria-hidden="true" />
            </span>

            <h3>Tu próximo logro</h3>

            <p>
              Completa los requisitos del curso para
              obtener tu certificado.
            </p>
          </div>
        )}

      {!loading &&
        rows.map((certificate) => {
          const published =
            certificate.signatureStatus === 'PUBLISHED';

          const score = Number(certificate.finalScore);

          const scoreLabel = Number.isFinite(score)
            ? score.toLocaleString('es-EC', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })
            : '—';

          const scale = certificate.scoreScale || 10;

          return (
            <article
              key={certificate.id}
              className={styles.certificate}
            >
              <div className={styles.cardTop}>
                <span className={styles.award}>
                  <FiAward aria-hidden="true" />
                </span>

                <span
                  className={`${styles.badge} ${
                    published
                      ? styles.published
                      : styles.pending
                  }`}
                >
                  {published ? (
                    <FiCheckCircle aria-hidden="true" />
                  ) : (
                    <FiClock aria-hidden="true" />
                  )}

                  {published
                    ? 'Disponible'
                    : 'Pendiente de firma'}
                </span>
              </div>

              <h3 className={styles.courseName}>
                {certificate.courseName}
              </h3>

              <div className={styles.metrics}>
                <div className={styles.metric}>
                  <span>Calificación</span>

                  <strong>
                    {scoreLabel}
                    <small>/{scale}</small>
                  </strong>
                </div>

                <div className={styles.metric}>
                  <span>Horas académicas</span>

                  <strong>60</strong>
                </div>
              </div>

              {published ? (
                <button
                  type="button"
                  className={styles.download}
                  disabled={busy}
                  onClick={() => download(certificate)}
                >
                  <FiDownload aria-hidden="true" />

                  {downloadingId === certificate.id
                    ? 'Descargando…'
                    : 'Descargar PDF firmado'}
                </button>
              ) : (
                <p className={styles.status}>
                  <FiClock aria-hidden="true" />

                  Disponible cuando el tutor publique
                  el PDF firmado.
                </p>
              )}

              <details className={styles.details}>
                <summary>Código del certificado</summary>

                <code>{certificate.unique_code}</code>
              </details>
            </article>
          );
        })}

      {downloadError && (
        <div className={styles.error} role="alert">
          {downloadError}
        </div>
      )}
    </section>
  );
}