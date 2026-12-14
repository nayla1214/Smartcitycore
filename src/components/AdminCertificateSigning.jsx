import {
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { createPortal } from 'react-dom';

import {
  FiAward,
  FiArrowLeft,
  FiArrowRight,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiDownload,
  FiFileText,
  FiRefreshCw,
  FiShield,
  FiUploadCloud,
  FiX,
} from 'react-icons/fi';

import { AuthContext } from '../context/AuthContext';
import { api } from '../services/api';

import {
  downloadCertificateFile,
  uploadSignedCertificateFile,
} from '../services/certificateFiles';

import styles from './AdminCertificateSigning.module.css';

const MAX_FILE_BYTES = 8 * 1024 * 1024;

const formatGrade = (value) =>
  Number(value).toLocaleString('es-EC', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = (value) => {
  if (!value) return '';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleDateString('es-EC', {
    timeZone: 'America/Guayaquil',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const formatFileSize = (bytes) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export default function AdminCertificateSigning() {
  const { user } = useContext(AuthContext);

  const identity = String(
    user?.id ?? user?._id ?? ''
  );

  const [rows, setRows] = useState([]);
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [retry, setRetry] = useState(0);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [downloadingId, setDownloadingId] =
    useState(null);

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [selected, setSelected] = useState(null);
  const [file, setFile] = useState(null);
  const [checked, setChecked] = useState(false);
  const [fileError, setFileError] = useState('');

  const generation = useRef(0);
  const actionLock = useRef(false);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const ticket = ++generation.current;

    setRows([]);
    setLoading(true);
    setError('');
    setSelected(null);
    setFile(null);
    setChecked(false);
    setFileError('');

    if (user?.role !== 'ADMIN') {
      setLoading(false);
      return undefined;
    }

    api
      .get(
        `/certificates/admin/list?offset=${offset}`
      )
      .then((data) => {
        if (!Array.isArray(data.certificates)) {
          throw new Error(
            'La lista de certificados no es válida.'
          );
        }

        if (ticket !== generation.current) {
          return;
        }

        setRows(data.certificates);
        setTotal(Number(data.total) || 0);
        setHasMore(Boolean(data.hasMore));
      })
      .catch((requestError) => {
        if (ticket === generation.current) {
          setError(
            requestError.message ||
              'No se pudieron cargar los certificados.'
          );
        }
      })
      .finally(() => {
        if (ticket === generation.current) {
          setLoading(false);
        }
      });

    return () => {
      generation.current += 1;
    };
  }, [
    identity,
    user?.role,
    offset,
    retry,
  ]);

  // Mantiene el foco dentro de la ventana y
  // restaura el desplazamiento al cerrarla.
  useEffect(() => {
    if (!selected) return undefined;

    const previousFocus = document.activeElement;
    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (!actionLock.current) {
          setSelected(null);
          setFile(null);
          setChecked(false);
          setFileError('');
          setError('');
        }

        return;
      }

      if (event.key !== 'Tab') return;

      const elements = Array.from(
        dialogRef.current?.querySelectorAll(
          'button:not([disabled]), ' +
            'input:not([disabled]), ' +
            '[tabindex="0"]'
        ) || []
      ).filter(
        (element) =>
          element.getClientRects().length > 0
      );

      if (!elements.length) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }

      const first = elements[0];
      const last = elements[elements.length - 1];
      const active = document.activeElement;

      if (
        event.shiftKey &&
        (active === first ||
          !dialogRef.current?.contains(active))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (active === last ||
          !dialogRef.current?.contains(active))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener(
      'keydown',
      handleKeyDown
    );

    return () => {
      document.body.style.overflow =
        previousOverflow;

      document.removeEventListener(
        'keydown',
        handleKeyDown
      );

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, [selected]);

  const refresh = () => {
    if (actionLock.current || loading) return;

    setMessage('');
    setRetry((value) => value + 1);
  };

  const openUpload = (certificate) => {
    if (actionLock.current || loading) return;

    setSelected(certificate);
    setFile(null);
    setChecked(false);
    setFileError('');
    setError('');
    setMessage('');
  };

  const closeUpload = () => {
    if (actionLock.current) return;

    setSelected(null);
    setFile(null);
    setChecked(false);
    setFileError('');
    setError('');
  };

  const selectFile = (event) => {
    const selectedFile =
      event.target.files?.[0] || null;

    setFile(null);
    setChecked(false);
    setFileError('');
    setError('');

    if (!selectedFile) return;

    if (
      !selectedFile.name
        .toLowerCase()
        .endsWith('.pdf')
    ) {
      setFileError(
        'Selecciona un archivo en formato PDF.'
      );

      event.target.value = '';
      return;
    }

    if (
      selectedFile.size < 100 ||
      selectedFile.size > MAX_FILE_BYTES
    ) {
      setFileError(
        'El PDF debe tener un tamaño máximo de 8 MB.'
      );

      event.target.value = '';
      return;
    }

    setFile(selectedFile);
  };

  const removeFile = () => {
    if (actionLock.current) return;

    setFile(null);
    setChecked(false);
    setFileError('');

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const download = async (
    certificate,
    signed
  ) => {
    if (actionLock.current || loading) return;

    actionLock.current = true;
    setBusy(true);
    setDownloadingId(certificate.id);
    setError('');
    setMessage('');

    const ticket = generation.current;

    try {
      await downloadCertificateFile(
        signed
          ? `/certificates/${certificate.id}/signed/download`
          : `/certificates/admin/${certificate.id}/unsigned`,

        `certificado-${certificate.unique_code}-${
          signed ? 'firmado' : 'para-firmar'
        }.pdf`
      );
    } catch (requestError) {
      if (ticket === generation.current) {
        setError(
          requestError.message ||
            'No se pudo descargar el certificado.'
        );
      }
    } finally {
      actionLock.current = false;
      setBusy(false);
      setDownloadingId(null);
    }
  };

  const publish = async (event) => {
    event.preventDefault();

    if (
      actionLock.current ||
      !selected ||
      !file ||
      !checked
    ) {
      return;
    }

    actionLock.current = true;

    setBusy(true);
    setError('');
    setMessage('');

    const ticket = generation.current;

    try {
      const data =
        await uploadSignedCertificateFile(
          selected.id,
          selected.unique_code,
          file
        );

      if (ticket !== generation.current) {
        return;
      }

      setRows((current) =>
        current.map((row) =>
          row.id === data.certificate.id
            ? data.certificate
            : row
        )
      );

      setSelected(null);
      setFile(null);
      setChecked(false);
      setFileError('');

      setMessage(
        data.message ||
          'El certificado firmado ya está disponible para el participante.'
      );
    } catch (requestError) {
      if (ticket === generation.current) {
        setError(
          requestError.message ||
            'No se pudo publicar el certificado.'
        );
      }
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  };

  if (user?.role !== 'ADMIN') {
    return null;
  }

  return (
    <>
      <section
        className={styles.panel}
        aria-labelledby="certificate-signing-title"
      >
        <header className={styles.hero}>
          <div className={styles.heroContent}>
            <span className={styles.eyebrow}>
              ADMINISTRADOR TUTOR
            </span>

            <h2 id="certificate-signing-title">
              Firma de certificados
            </h2>

            <p>
              Revisa y entrega los certificados
              firmados de tus participantes.
            </p>
          </div>

          <div
            className={styles.heroIcon}
            aria-hidden="true"
          >
            <FiAward />
          </div>
        </header>

        <div className={styles.body}>
          <div className={styles.toolbar}>
            <div className={styles.listHeading}>
              <h3>Certificados del curso</h3>

              <span className={styles.count}>
                {total}
              </span>
            </div>

            <button
              type="button"
              className={styles.secondaryButton}
              onClick={refresh}
              disabled={loading || busy}
            >
              <FiRefreshCw
                aria-hidden="true"
                className={
                  loading ? styles.spinning : ''
                }
              />

              Actualizar
            </button>
          </div>

          {!selected && error && (
            <div
              className={styles.error}
              role="alert"
            >
              <FiX aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {message && (
            <div
              className={styles.success}
              role="status"
            >
              <FiCheckCircle aria-hidden="true" />
              <span>{message}</span>
            </div>
          )}

          {loading && (
            <div
              className={styles.empty}
              role="status"
            >
              <FiRefreshCw
                className={styles.spinning}
                aria-hidden="true"
              />

              <p>Consultando certificados…</p>
            </div>
          )}

          {!loading &&
            !error &&
            rows.length === 0 && (
              <div className={styles.empty}>
                <div
                  className={styles.emptyIcon}
                >
                  <FiAward aria-hidden="true" />
                </div>

                <h3>
                  Todavía no hay certificados
                </h3>

                <p>
                  Aparecerán cuando los
                  participantes completen los
                  requisitos del curso.
                </p>
              </div>
            )}

          {!loading && (
            <div className={styles.list}>
              {rows.map((certificate) => {
                const published =
                  certificate.signatureStatus ===
                  'PUBLISHED';

                const downloading =
                  downloadingId ===
                  certificate.id;

                return (
                  <article
                    className={styles.certificate}
                    key={certificate.id}
                  >
                    <div
                      className={
                        styles.certificateTop
                      }
                    >
                      <div
                        className={
                          styles.participant
                        }
                      >
                        <div
                          className={
                            styles.avatar
                          }
                          aria-hidden="true"
                        >
                          {certificate.participantName
                            ?.trim()
                            .charAt(0)
                            .toUpperCase() ||
                            'P'}
                        </div>

                        <div
                          className={
                            styles.participantText
                          }
                        >
                          <h4>
                            {
                              certificate.participantName
                            }
                          </h4>

                          <p>
                            {
                              certificate.courseName
                            }
                          </p>
                        </div>
                      </div>

                      <span
                        className={`${styles.badge} ${
                          published
                            ? styles.published
                            : styles.pending
                        }`}
                      >
                        {published ? (
                          <FiCheckCircle
                            aria-hidden="true"
                          />
                        ) : (
                          <FiClock
                            aria-hidden="true"
                          />
                        )}

                        {published
                          ? 'Publicado'
                          : 'Pendiente de firma'}
                      </span>
                    </div>

                    <div
                      className={
                        styles.certificateDetails
                      }
                    >
                      <span
                        className={
                          styles.grade
                        }
                      >
                        <FiAward
                          aria-hidden="true"
                        />

                        <strong>
                          {formatGrade(
                            certificate.finalScore
                          )}
                          /10
                        </strong>
                      </span>

                      {certificate.issue_date && (
                        <span
                          className={
                            styles.date
                          }
                        >
                          Emitido el{' '}
                          {formatDate(
                            certificate.issue_date
                          )}
                        </span>
                      )}
                    </div>

                    <div
                      className={styles.code}
                    >
                      <span>Código único</span>

                      <code>
                        {
                          certificate.unique_code
                        }
                      </code>
                    </div>

                    <div
                      className={
                        styles.cardFooter
                      }
                    >
                      <p
                        className={
                          styles.cardHint
                        }
                      >
                        {published
                          ? 'Disponible para el participante.'
                          : 'Listo para descargar y firmar.'}
                      </p>

                      <div
                        className={
                          styles.actions
                        }
                      >
                        {published ? (
                          <button
                            type="button"
                            className={
                              styles.primaryButton
                            }
                            disabled={
                              busy || loading
                            }
                            onClick={() =>
                              download(
                                certificate,
                                true
                              )
                            }
                          >
                            <FiDownload
                              aria-hidden="true"
                            />

                            {downloading
                              ? 'Descargando…'
                              : 'Descargar firmado'}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className={
                                styles.secondaryButton
                              }
                              disabled={
                                busy || loading
                              }
                              onClick={() =>
                                download(
                                  certificate,
                                  false
                                )
                              }
                            >
                              <FiDownload
                                aria-hidden="true"
                              />

                              {downloading
                                ? 'Descargando…'
                                : 'Descargar para firmar'}
                            </button>

                            <button
                              type="button"
                              className={
                                styles.primaryButton
                              }
                              disabled={
                                busy || loading
                              }
                              onClick={() =>
                                openUpload(
                                  certificate
                                )
                              }
                            >
                              <FiUploadCloud
                                aria-hidden="true"
                              />

                              Cargar firmado
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {total > 20 && (
            <div className={styles.pagination}>
              <span>
                Página{' '}
                {Math.floor(offset / 20) + 1}
              </span>

              <div className={styles.actions}>
                <button
                  type="button"
                  className={
                    styles.secondaryButton
                  }
                  disabled={
                    loading ||
                    busy ||
                    offset === 0
                  }
                  onClick={() =>
                    setOffset((value) =>
                      Math.max(0, value - 20)
                    )
                  }
                >
                  <FiArrowLeft
                    aria-hidden="true"
                  />

                  Anterior
                </button>

                <button
                  type="button"
                  className={
                    styles.secondaryButton
                  }
                  disabled={
                    loading ||
                    busy ||
                    !hasMore
                  }
                  onClick={() =>
                    setOffset(
                      (value) => value + 20
                    )
                  }
                >
                  Siguiente

                  <FiArrowRight
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
          )}

          <div className={styles.reviewNote}>
            <FiShield aria-hidden="true" />

            <p>
              Verifica la firma y los datos del
              documento en FirmaEC antes de
              publicarlo.
            </p>
          </div>
        </div>
      </section>

      {selected &&
        createPortal(
          <div
            className={styles.modalOverlay}
            onClick={(event) => {
              if (
                event.target ===
                event.currentTarget
              ) {
                closeUpload();
              }
            }}
          >
            <section
              ref={dialogRef}
              className={styles.modal}
              role="dialog"
              aria-modal="true"
              aria-labelledby="signed-upload-title"
              aria-describedby="signed-upload-description"
              tabIndex={-1}
            >
              <header
                className={styles.modalHeader}
              >
                <div
                  className={
                    styles.modalTitleGroup
                  }
                >
                  <span
                    className={
                      styles.modalIcon
                    }
                    aria-hidden="true"
                  >
                    <FiUploadCloud />
                  </span>

                  <div>
                    <span
                      className={
                        styles.eyebrow
                      }
                    >
                      ENTREGA DEL CERTIFICADO
                    </span>

                    <h2 id="signed-upload-title">
                      Publicar PDF firmado
                    </h2>
                  </div>
                </div>

                <button
                  ref={closeButtonRef}
                  type="button"
                  className={
                    styles.closeButton
                  }
                  onClick={closeUpload}
                  disabled={busy}
                  aria-label="Cerrar ventana"
                >
                  <FiX aria-hidden="true" />
                </button>
              </header>

              <form onSubmit={publish}>
                <div
                  className={styles.modalBody}
                >
                  <p
                    id="signed-upload-description"
                    className={
                      styles.modalDescription
                    }
                  >
                    Adjunta el certificado que
                    firmaste y verificaste en
                    FirmaEC.
                  </p>

                  <div
                    className={
                      styles.recipient
                    }
                  >
                    <span
                      className={
                        styles.recipientIcon
                      }
                      aria-hidden="true"
                    >
                      <FiAward />
                    </span>

                    <div>
                      <span>
                        Participante
                      </span>

                      <strong>
                        {
                          selected.participantName
                        }
                      </strong>

                      <p>
                        {selected.courseName}
                      </p>
                    </div>

                    <span
                      className={
                        styles.recipientGrade
                      }
                    >
                      {formatGrade(
                        selected.finalScore
                      )}
                      /10
                    </span>
                  </div>

                  <div
                    className={
                      styles.modalCode
                    }
                  >
                    <span>
                      Código del certificado
                    </span>

                    <code>
                      {selected.unique_code}
                    </code>
                  </div>

                  <label
                    className={`${styles.uploadArea} ${
                      file
                        ? styles.uploadAreaSelected
                        : ''
                    } ${
                      busy
                        ? styles.uploadAreaDisabled
                        : ''
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      className={
                        styles.fileInput
                      }
                      disabled={busy}
                      onChange={selectFile}
                      aria-label="Seleccionar certificado PDF firmado"
                    />

                    <span
                      className={
                        styles.uploadIcon
                      }
                      aria-hidden="true"
                    >
                      {file ? (
                        <FiCheck />
                      ) : (
                        <FiUploadCloud />
                      )}
                    </span>

                    <strong>
                      {file
                        ? 'PDF seleccionado'
                        : 'Selecciona el PDF firmado'}
                    </strong>

                    <span>
                      {file
                        ? 'Puedes elegir otro archivo antes de publicar.'
                        : 'Haz clic aquí para buscarlo en tu computadora.'}
                    </span>

                    <small>
                      Formato PDF · Máximo 8 MB
                    </small>
                  </label>

                  {file && (
                    <div
                      className={
                        styles.selectedFile
                      }
                    >
                      <FiFileText
                        aria-hidden="true"
                      />

                      <div>
                        <strong>
                          {file.name}
                        </strong>

                        <span>
                          {formatFileSize(
                            file.size
                          )}
                        </span>
                      </div>

                      <button
                        type="button"
                        className={
                          styles.removeFile
                        }
                        onClick={removeFile}
                        disabled={busy}
                        aria-label="Quitar archivo seleccionado"
                      >
                        <FiX
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  )}

                  {(fileError || error) && (
                    <div
                      className={styles.error}
                      role="alert"
                    >
                      <FiX
                        aria-hidden="true"
                      />

                      <span>
                        {fileError || error}
                      </span>
                    </div>
                  )}

                  <label
                    className={styles.confirm}
                  >
                    <input
                      type="checkbox"
                      required
                      checked={checked}
                      disabled={busy || !file}
                      onChange={(event) =>
                        setChecked(
                          event.target.checked
                        )
                      }
                    />

                    <span>
                      <strong>
                        Confirmo la revisión
                      </strong>

                      <span>
                        Verifiqué la firma en
                        FirmaEC y comprobé que
                        el nombre, curso, nota
                        y código coinciden con
                        este certificado.
                      </span>
                    </span>
                  </label>

                  <p
                    className={
                      styles.publishNote
                    }
                  >
                    Al publicar, el participante
                    podrá descargar este PDF.
                    El archivo no podrá
                    reemplazarse desde esta
                    pantalla.
                  </p>
                </div>

                <footer
                  className={
                    styles.modalFooter
                  }
                >
                  <button
                    type="button"
                    className={
                      styles.secondaryButton
                    }
                    onClick={closeUpload}
                    disabled={busy}
                  >
                    Cancelar
                  </button>

                  <button
                    type="submit"
                    className={
                      styles.primaryButton
                    }
                    disabled={
                      busy ||
                      !file ||
                      !checked
                    }
                  >
                    {busy ? (
                      <FiRefreshCw
                        className={
                          styles.spinning
                        }
                        aria-hidden="true"
                      />
                    ) : (
                      <FiCheckCircle
                        aria-hidden="true"
                      />
                    )}

                    {busy
                      ? 'Publicando…'
                      : 'Publicar certificado'}
                  </button>
                </footer>
              </form>
            </section>
          </div>,
          document.body
        )}
    </>
  );
}